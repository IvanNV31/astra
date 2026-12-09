import { test,expect,type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { CatalogTitle,CatalogRegistration } from "../../supabase/functions/_shared/catalog-contract";
const url=process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!["localhost","127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Week-two tests require local Supabase");
const admin=createClient(url,process.env.ASTRA_LOCAL_AUTH_ADMIN_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
const id=(letter="A")=>process.env[`ASTRA_AUTH_${letter}_ID`]!;
const fixtures:{item:CatalogTitle;registration:CatalogRegistration}[]=[];
let listId="";
let original:{display_name:string;username:string;avatar_path:string|null};
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nGOY1lRBU8QwasGoBaMWjFowasGoBaMWjFowasGoBaMWDBULALyaQFs8vLWsAAAAAElFTkSuQmCC","base64");
test.beforeAll(async()=>{
 const base=1600000000+Math.floor(Math.random()*100000000);
 for (const [index,mediaType] of (["movie","series","anime"] as const).entries()) {
  const item:CatalogTitle={provider:mediaType==="anime"?"anilist":"tmdb",externalId:String(base+index),mediaType,name:["Película compartida QA","Serie compartida QA","Anime sin notas QA"][index],format:mediaType==="anime"?"TV":null,originalName:null,overview:"Proveedor de prueba",posterUrl:null,backdropUrl:null,releaseDate:"2026-12-01",year:2026,genres:["Drama"],providerScore:null,providerVoteCount:null,status:null,episodeCount:null,seasonCount:mediaType==="series"?2:null,runtimeMinutes:null,seasons:mediaType==="series"?[{externalId:String(base+10),number:1,name:"Temporada A",episodeCount:8},{externalId:String(base+11),number:2,name:"Temporada B",episodeCount:8}]:[],sourceUrl:"https://www.themoviedb.org/"};
  const result=await admin.rpc("register_catalog_title",{p_item:item});expect(result.error).toBeNull();fixtures.push({item,registration:result.data});
 }
 original=(await admin.from("profiles").select("display_name,username,avatar_path").eq("id",id()).single()).data!;
});
test.beforeEach(async()=>{
 const list=await admin.from("lists").insert({owner_id:id(),name:"Lista de comparación QA",description:"Opiniones del grupo"}).select("id").single();expect(list.error).toBeNull();listId=list.data!.id;
 expect((await admin.from("list_members").insert([{list_id:listId,user_id:id("B"),role:"editor",status:"active"},{list_id:listId,user_id:id("C"),role:"viewer",status:"active"}])).error).toBeNull();
 expect((await admin.from("list_items").insert(fixtures.map(value=>({list_id:listId,title_id:value.registration.id})))).error).toBeNull();
});
test.afterEach(async()=>{
 expect((await admin.from("lists").delete().eq("id",listId)).error).toBeNull();
 expect((await admin.from("ratings").delete().in("title_id",fixtures.map(value=>value.registration.id))).error).toBeNull();
 expect((await admin.from("profiles").update(original).eq("id",id())).error).toBeNull();
 const files=await admin.storage.from("avatars").list(id());expect(files.error).toBeNull();
 if(files.data!.length) expect((await admin.storage.from("avatars").remove(files.data!.map(file=>`${id()}/${file.name}`))).error).toBeNull();
});
test.afterAll(async()=>{for(const value of fixtures) expect((await admin.from("titles").delete().eq("id",value.registration.id)).error).toBeNull();});
async function login(page:Page,letter="A",view="perfil") {
 await page.goto(`/#${view}`);await page.getByLabel("Correo",{exact:true}).fill(process.env[`ASTRA_AUTH_${letter}_EMAIL`]!);await page.getByLabel("Contraseña",{exact:true}).fill(process.env[`ASTRA_AUTH_${letter}_PASSWORD`]!);await page.getByRole("button",{name:"Entrar",exact:true}).click();
 await expect(page.locator(".topbar")).toBeVisible();
}
async function client(letter:string) {
 const value=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
 expect((await value.auth.signInWithPassword({email:process.env[`ASTRA_AUTH_${letter}_EMAIL`]!,password:process.env[`ASTRA_AUTH_${letter}_PASSWORD`]!})).error).toBeNull();return value;
}
test("authorized comparison averages people before seasons and updates through real Realtime",async({page})=>{
 for(const row of [{user_id:id(),title_id:fixtures[0].registration.id,season_id:null,score:4},{user_id:id("B"),title_id:fixtures[0].registration.id,season_id:null,score:2},{user_id:id(),title_id:fixtures[1].registration.id,season_id:fixtures[1].registration.seasons[0].id,score:1},{user_id:id(),title_id:fixtures[1].registration.id,season_id:fixtures[1].registration.seasons[1].id,score:5},{user_id:id("B"),title_id:fixtures[1].registration.id,season_id:fixtures[1].registration.seasons[0].id,score:5}]) expect((await admin.from("ratings").insert({user_id:row.user_id,title_id:row.title_id,season_id:row.season_id as string | null,score:row.score})).error).toBeNull();
 const sent:string[]=[];page.on("websocket",socket=>socket.on("framesent",event=>sent.push(String(event.payload))));
 await login(page,"A",`lista/${listId}`);await page.getByRole("button",{name:"Comparación de notas",exact:true}).click();
 const region=page.getByRole("region",{name:"Detalle y comparación de la lista",exact:true});
 await expect(region.getByText("Comparación actualizada en vivo",{exact:true})).toBeVisible();
 const movie=region.locator("article").filter({has:page.getByRole("heading",{name:"Película compartida QA",exact:true})});
 const series=region.locator("article").filter({has:page.getByRole("heading",{name:"Serie compartida QA",exact:true})});
 await expect(movie.getByText("Promedio: 3,0 / 5",{exact:true})).toBeVisible();await expect(series.getByText("Promedio: 4,0 / 5",{exact:true})).toBeVisible();
 await expect(region.getByText("Nadie ha puntuado",{exact:true})).toBeVisible();
 await region.getByRole("button",{name:"Comparar Película compartida QA",exact:true}).click();
 const dialog=page.getByRole("dialog");await expect(dialog.getByText("Sin puntuar",{exact:true})).toBeVisible();
 const second=await client("B");expect((await second.rpc("set_personal_rating",{p_title:fixtures[0].registration.id,p_score:4})).error).toBeNull();
 await expect(dialog.getByText("Diferencia: 0,0 · Unanimidad",{exact:true})).toBeVisible();
 await page.screenshot({path:test.info().outputPath("shared-opinions.png"),fullPage:false});
 expect((await second.rpc("set_personal_rating",{p_title:fixtures[0].registration.id})).error).toBeNull();
 await expect(dialog.getByText("Falta otra opinión para comparar",{exact:true})).toBeVisible();
 await page.keyboard.press("Escape");await expect(region.getByRole("button",{name:"Comparar Película compartida QA",exact:true})).toBeFocused();
 await region.getByRole("button",{name:"Filas",exact:true}).click();await expect(region.locator(".comparison-rows")).toBeVisible();
 await region.getByLabel("Buscar en comparación",{exact:true}).fill("serie");await expect(region.locator("article")).toHaveCount(1);
 await page.goto("/#perfil");await expect(region).toHaveCount(0);await expect.poll(()=>sent.some(frame=>frame.includes('"phx_leave"'))).toBe(true);
 await second.auth.signOut();
});
test("comparison handles failed reads, retry and access revoked on server",async({page})=>{
 await login(page,"C",`lista/${listId}`);await page.getByRole("button",{name:"Comparación de notas",exact:true}).click();
 const region=page.getByRole("region",{name:"Detalle y comparación de la lista",exact:true});
 await expect(region.getByText("Comparación actualizada en vivo",{exact:true})).toBeVisible();
 await expect(region.getByText("Nadie ha puntuado",{exact:true})).toHaveCount(3);
 let broken=true;await page.route(url=>url.pathname==="/rest/v1/rpc/get_list_detail",route=>broken?route.fulfill({status:503,json:{message:"private SQL details"}}):route.continue());
 await region.getByRole("button",{name:"Actualizar comparación",exact:true}).click();
 await expect(region.getByRole("alert")).toContainText("No pudimos actualizar");await expect(page.getByText("private SQL details")).toHaveCount(0);
 await region.getByRole("button",{name:"Reintentar comparación",exact:true}).focus();
 broken=false;await page.keyboard.press("Enter");await expect(region.getByText("Nadie ha puntuado",{exact:true})).toHaveCount(3);
 expect((await admin.from("list_members").delete().eq("list_id",listId).eq("user_id",id("C"))).error).toBeNull();
 await page.reload();await expect(page.getByRole("heading",{name:"Esta lista no está disponible",exact:true})).toBeVisible();await expect(region).toHaveCount(0);
});
test("profile identity and private avatar persist, then avatar removal and simple settings persist",async({page})=>{
 await login(page);await page.getByRole("button",{name:"Editar perfil",exact:true}).click();const dialog=page.getByRole("dialog");
 await dialog.getByLabel("Nombre",{exact:true}).fill("Ana Renovada");const handle=`edit_${crypto.randomUUID().replaceAll("-","").slice(0,10)}`;await dialog.getByLabel("Usuario",{exact:true}).fill(handle.toUpperCase());
 await dialog.getByLabel("Avatar",{exact:true}).setInputFiles({name:"avatar.png",mimeType:"image/png",buffer:png});await dialog.getByRole("button",{name:"Guardar perfil",exact:true}).click();
 await expect(dialog.getByRole("status")).toHaveText("Perfil guardado");await page.keyboard.press("Escape");
 await expect(page.getByRole("region",{name:"Mi perfil"}).getByRole("heading",{name:"Ana Renovada",exact:true})).toBeVisible();await expect(page.getByRole("region",{name:"Mi perfil"}).getByLabel("Avatar de Ana Renovada",{exact:true})).toBeVisible();
 await page.reload();await expect(page.getByRole("region",{name:"Mi perfil"}).getByText(`@${handle}`,{exact:true})).toBeVisible();await expect(page.getByRole("region",{name:"Mi perfil"}).getByLabel("Avatar de Ana Renovada",{exact:true})).toBeVisible();
 await expect.poll(()=>page.getByRole("region",{name:"Mi perfil"}).locator(".account-avatar img").evaluate((image:HTMLImageElement)=>image.naturalWidth)).toBe(32);
 const profile=(await admin.from("profiles").select("avatar_path").eq("id",id()).single()).data!;const other=await client("B");expect((await other.storage.from("avatars").createSignedUrl(profile.avatar_path!,60)).error).not.toBeNull();
 await other.storage.from("avatars").remove([profile.avatar_path!]);expect((await admin.storage.from("avatars").download(profile.avatar_path!)).error).toBeNull();await other.auth.signOut();
 await page.screenshot({path:test.info().outputPath("edited-profile.png"),fullPage:true});
 await page.getByRole("button",{name:"Editar perfil",exact:true}).click();await dialog.getByRole("button",{name:"Quitar avatar",exact:true}).click();await dialog.getByRole("button",{name:"Guardar perfil",exact:true}).click();await expect(dialog.getByRole("status")).toHaveText("Perfil guardado");await page.keyboard.press("Escape");
 await page.getByRole("button",{name:"Abrir configuración",exact:true}).click();await page.getByLabel("Nombre",{exact:true}).fill("Ana Configurada");await page.getByRole("button",{name:"Guardar perfil",exact:true}).click();await expect(page.getByRole("status").filter({hasText:"Perfil guardado"})).toBeVisible();
 await page.getByRole("button",{name:"Oscuro",exact:true}).click();await page.getByRole("switch",{name:"Reducir movimiento",exact:false}).check();await page.reload();
 await expect(page.getByLabel("Nombre",{exact:true})).toHaveValue("Ana Configurada");await expect(page.locator(".astra")).toHaveAttribute("data-theme","dark");await expect(page.getByRole("switch",{name:"Reducir movimiento",exact:false})).toBeChecked();
 await page.screenshot({path:test.info().outputPath("simple-settings.png"),fullPage:true});
});
test("profile rejects occupied usernames, invalid files and failed uploads without changing saved identity",async({page})=>{
 const occupied=(await admin.from("profiles").select("username").eq("id",id("B")).single()).data!.username;
 await login(page);await page.getByRole("button",{name:"Editar perfil",exact:true}).click();const dialog=page.getByRole("dialog");
 await dialog.getByLabel("Usuario",{exact:true}).fill(occupied);await dialog.getByRole("button",{name:"Guardar perfil",exact:true}).click();await expect(dialog.getByRole("alert")).toContainText("ocupado");
 await dialog.getByLabel("Usuario",{exact:true}).fill(original.username);await dialog.getByLabel("Avatar",{exact:true}).setInputFiles({name:"fake.png",mimeType:"image/png",buffer:Buffer.from("not a PNG")});await dialog.getByRole("button",{name:"Guardar perfil",exact:true}).click();await expect(dialog.getByRole("alert")).toContainText("válida");
 await dialog.getByLabel("Avatar",{exact:true}).setInputFiles({name:"large.png",mimeType:"image/png",buffer:Buffer.alloc(2097153)});await dialog.getByRole("button",{name:"Guardar perfil",exact:true}).click();await expect(dialog.getByRole("alert")).toContainText("2 MiB");
 await page.route(url=>url.pathname.startsWith("/storage/v1/object/avatars/") && !url.pathname.includes("sign"),route=>route.fulfill({status:503,json:{message:"private storage error"}}));
 await dialog.getByLabel("Avatar",{exact:true}).setInputFiles({name:"avatar.png",mimeType:"image/png",buffer:png});await dialog.getByRole("button",{name:"Guardar perfil",exact:true}).click();await expect(dialog.getByRole("alert")).toContainText("No pudimos subir");
 expect((await admin.from("profiles").select("username,avatar_path").eq("id",id()).single()).data).toEqual({username:original.username,avatar_path:null});
});
