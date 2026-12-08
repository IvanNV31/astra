import test from "node:test";
import assert from "node:assert/strict";
import { ListComparisonController } from "./list-comparison.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types.ts";
test("comparison discards a pending response after disposal and rejects a changed account",async()=>{
  let release!: (value:unknown)=>void; let id="owner"; let dispatched=0;
  const client={ auth:{ getSession:async()=>({data:{session:{user:{id},access_token:"fixture"}},error:null}) },
    rpc:()=>{ dispatched++; return {setHeader(){return this;},abortSignal(){return new Promise(resolve=>{release=resolve;});}};}
  } as unknown as SupabaseClient<Database>;
  const controller=new ListComparisonController("list","owner",client,()=>{});
  const pending=controller.refresh(); await new Promise(resolve=>setTimeout(resolve,0)); controller.dispose();
  release({data:{titles:[{name:"private"}]},error:null}); await pending;
  assert.equal(controller.getSnapshot().detail,null);
  id="other"; await controller.refresh(); assert.equal(dispatched,1); assert.equal(controller.getSnapshot().status,"error");
});
