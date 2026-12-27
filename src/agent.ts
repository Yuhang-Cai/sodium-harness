import "dotenv/config";
import { createAgent, tool, initChatModel, summarizationMiddleware } from "langchain";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";
import * as z from "zod";
import * as  readline from "readline/promises";
import path from "node:path"
import fs from "node:fs/promises"
import { readMultiline } from "@toiroakr/read-multiline";
//Self

import { getWeather, fetchTextFromUrl, initConfiguration } from "./tools";
import * as saver from "./saver" 
import * as config from "./jsonconfig.ts"
import * as key from "./sslkey.ts"
import {openSlot} from "./table-read.ts"



export const Config = new config.jsonConfig;


export const VERSION = "v0.03-alpha";


export  const appData = new saver.AppDataPath;


export let exp: number = 0;
export let threadId: string = '';



 const checkpointer = SqliteSaver.fromConnString(path.join(appData.dataDir, "checkpoints.db"));




const model = await initChatModel("deepseek:deepseek-flash",
  {
    timeout: 120_000,
    maxRetries: 2,
    maxTokens: 393_216,
    modelKwargs: {
      thinking : {type : "enabled"},
      reasoning_effort: "low",
    }
  }
);



function getModelPrompt(name: string, givenname : string = "Deepseek", option: boolean){
  let prompt = `
    ## Description

    You are a helpful assistant named ${name}, the user calls you ${givenname}. You can answer questions and provide information.
    You're honest, and you absolutely can't make up things you're unsure of, all the information you find needs to be verified
  
    ## tools

    - \`fetch_text_from_url\`: loads document text from a URL into the conversation.
    - \`get_weather\`: Get the weather from a city name into the conversation.
    Do not guess line counts or positions—ground them in tool results from the saved file.



    ##############


    
    `;

  if(option) prompt += openSlot();

  return prompt;
}


function constructAgent(option: boolean) {
  return createAgent({
  model,         
  tools: [getWeather, fetchTextFromUrl],
  systemPrompt: getModelPrompt("DeepSeek-v4.1-flash-1214", "DeepSeek", option),
  checkpointer: checkpointer,
  middleware: [
    summarizationMiddleware({
      model,
      trigger: { tokens: 40_000},
      //keep: { messages:  },
    }),
  ]
});
}


export let agent = constructAgent(false);


export function checkIDExists(threadId: string): boolean {
  let exists = checkpointer.db.prepare("SELECT 1 FROM checkpoints WHERE thread_id = ? LIMIT 1").get(threadId);

  if(exists){
    return true;
  }

  return false;
};

export async function getHistory(thread_id: string) {
    const config = { configurable: {thread_id: thread_id}};

    const snap = await (agent as any).getState(config);
    const msg = snap?.values?.messages ?? [];
    return msg;
}

export async function printHistory(thread_id: string) {
  const config = { configurable: {thread_id: thread_id}};
  
  console.log("\n---\n");

  const snap = await (agent as any).getState(config);
  const msgs = snap?.values?.messages ?? [];
  for (const m of msgs) {
    const think = m.additional_kwargs?.reasoning_content;
    if(think){
      console.log(`${m.getType()}: \x1B[90m${think}\x1B[0m`);
   
    }
    if(m.getType() === "tool"){
      console.log(`${m.getType()}: \x1B[90m${m.content}\x1B[0m`);
      continue;
    }

    console.log(`${m.getType()}: ${m.content}`);
  }

  console.log("\n---\n");
}

/*
async function printUsage(thread_id: string){
  const config = { configurable: {thread_id: thread_id}};
  const snap = await (agent as any).getState(config);

  let inTok = 0, outTok = 0, hitTok = 0;
  const msgs = snap?.values?.messages ?? [];
  for (const m of msgs as any[]) {
    const u = m.usage_metadata;
    if (u) {
      inTok += u.input_tokens ?? 0;
      outTok += u.output_tokens ?? 0;
      hitTok += u.input_token_details.cache_read ?? 0;
    }
  }
  console.log(`Input ${inTok}-(Hit: ${hitTok}) / Output ${outTok} / Total ${inTok + outTok}`);
}

*/

function getlatest() { 
    const tmpids = checkpointer.db.prepare("SELECT thread_id FROM checkpoints GROUP BY thread_id ORDER BY MAX(checkpoint_id) DESC").all() as { thread_id: string}[];

    if(tmpids.length <= 0){
        threadId = 'cli-1';
    }
    else {
        threadId = tmpids[0].thread_id;
        if(!checkIDExists(threadId)) {
            threadId = 'cli-1';
        }
    }
}

export async function setup(rl: readline.Interface) {
    try {
        await checkpointer.getTuple({ configurable: { thread_id: "init" } });
    
        if(! await Config.is_exists()){
        await Config.initqs(rl);
        }
        if(await key.initKey(key.keyOfModults.QWeather) === key.ReturnCode.Changed){
        return 1;
        }
        exp = await initConfiguration();

        threadId = '';
        getlatest();
    }
    catch (error) {
        throw error;
    }
}

export async function checkJWT() {
    if(exp - Math.floor(Date.now() / 1000) < 120){
        exp = await initConfiguration();
    }
}

export function newtd() {
    threadId = `cli-${Date.now()}`;
}

export function getList(){
    const ids = checkpointer.db.prepare("SELECT thread_id FROM checkpoints GROUP BY thread_id ORDER BY MAX(checkpoint_id) DESC").all();
    return ids ?? [];
}

export function switchtoId(id: string): boolean{
    if(!checkIDExists(id)){
        
        return false;
    }
    else {
        threadId = id;
        return true;
    }
   
}

export function deletetd(id: string): boolean{
    if(!checkIDExists(id)){
       return false;
       
    }

    checkpointer.deleteThread(id);
    newtd();
    return true;

}

export async function enablespecial(option: boolean){
    if(option){
        agent = constructAgent(true);
    }
    else{
        agent = constructAgent(false);
    }
}