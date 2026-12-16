import test from "node:test";
import assert from "node:assert/strict";
import { profileValues,validateAvatar } from "./profile-editor.ts";
test("profile edits normalize handles and count names as Unicode characters",()=>{
  assert.deepEqual(profileValues("  Ana Núñez  "," @ANA_12 "),{name:"Ana Núñez",username:"ana_12"});
  assert.ok(profileValues("🌟".repeat(40),"valid_user"));
  for(const [name,username] of [[" ","valid"],["a".repeat(41),"valid"],["Ana","ab"],["Ana","bad-user"],["Ana","@".repeat(4)]]) assert.equal(profileValues(name,username),null);
});
test("avatars validate the type, actual signature and 2 MiB limit",async()=>{
  const make=(type:string,bytes:number[],size=bytes.length)=>({type,size,arrayBuffer:async()=>new Uint8Array(bytes).buffer});
  assert.equal(await validateAvatar(make("image/png",[137,80,78,71,13,10,26,10])),null);
  assert.equal(await validateAvatar(make("image/jpeg",[255,216,255,0])),null);
  assert.equal(await validateAvatar(make("image/webp",Array.from("RIFF1234WEBP",c=>c.charCodeAt(0)))),null);
  assert.match((await validateAvatar(make("image/png",[60,115,118,103])))!,/válida/);
  assert.match((await validateAvatar(make("image/svg+xml",[60,115,118,103])))!,/válida/);
  assert.match((await validateAvatar(make("image/png",[137],2097153)))!,/2 MiB/);
});

import { ProfileEditorController } from "./profile-editor.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types.ts";
const initial={id:"account-a",display_name:"Ana",username:"ana",avatar_path:null};
test("profile writes cannot dispatch under a switched account",async()=>{
  let scoped=0;
  const shared={auth:{getSession:async()=>({data:{session:{user:{id:"account-b"},access_token:"fixture-b"}},error:null})}} as unknown as SupabaseClient<Database>;
  const controller=new ProfileEditorController(initial,shared,()=>{scoped++;throw Error("must not dispatch");},()=>{});
  assert.equal(await controller.save("Ana nueva","ana_nueva"),false);assert.equal(scoped,0);assert.equal(controller.getSnapshot().profile.username,"ana");
});
test("logout during profile session lookup cancels the write",async()=>{
  let release!:(value:unknown)=>void;let scoped=0;
  const shared={auth:{getSession:()=>new Promise(resolve=>{release=resolve;})}} as unknown as SupabaseClient<Database>;
  const controller=new ProfileEditorController(initial,shared,()=>{scoped++;throw Error("must not dispatch");},()=>{});
  const save=controller.save("Ana nueva","ana_nueva");controller.dispose();release({data:{session:{user:{id:"account-a"},access_token:"fixture-a"}},error:null});
  assert.equal(await save,false);assert.equal(scoped,0);
});
test("a stale profile read cannot overwrite a newer confirmed identity",async()=>{
  const gates:((value:unknown)=>void)[]=[];
  const shared={auth:{getSession:async()=>({data:{session:{user:{id:"account-a"},access_token:"fixture-a"}},error:null})}} as unknown as SupabaseClient<Database>;
  const scoped={from:()=>({select(){return this;},eq(){return this;},single(){return new Promise(resolve=>gates.push(resolve));}})} as unknown as SupabaseClient<Database>;
  const activated:string[]=[];const controller=new ProfileEditorController(initial,shared,()=>scoped,profile=>activated.push(profile.username));
  const first=controller.refresh();await new Promise(resolve=>setTimeout(resolve,0));const second=controller.refresh();await new Promise(resolve=>setTimeout(resolve,0));
  gates[1]({data:{...initial,username:"updated"},error:null});await second;gates[0]({data:initial,error:null});await first;
  assert.equal(controller.getSnapshot().profile.username,"updated");assert.deepEqual(activated,["updated"]);
});

test("GIF avatars and covers are accepted up to 5 MiB only when allowed",async()=>{
  const gif=(size?:number)=>({size:size ?? 10,type:"image/gif",arrayBuffer:async()=>new Uint8Array(Array.from("GIF89a....",c=>c.charCodeAt(0))).buffer});
  assert.equal(await validateAvatar(gif(),undefined,true),null);
  assert.match((await validateAvatar(gif(),undefined,false))!,/válida/);
  assert.match((await validateAvatar(gif(5242881),undefined,true))!,/5 MiB/);
  assert.match((await validateAvatar({size:10,type:"image/gif",arrayBuffer:async()=>new Uint8Array([1,2,3,4,5,6]).buffer},undefined,true))!,/GIF válida/);
});
