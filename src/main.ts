import "dotenv/config";
import { createAgent, tool, initChatModel, summarizationMiddleware } from "langchain";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";
import * as z from "zod";
import * as  readline from "readline/promises";
import path from "node:path"

//Self

import { getWeather, fetchTextFromUrl, initConfiguration } from "./tools";
import * as saver from "./saver" 
import * as config from "./jsonconfig.ts"
import * as key from "./sslkey.ts"
const Config = new config.jsonConfig;




const VERSION = "v0.02-alpha";













const appData = new saver.AppDataPath;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});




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



async function getModelPrompt(name: string, givenname : string = "Deepseek"){
  const prompt = `
    ## Description

    You are a helpful assistant named ${name}, the user calls you ${givenname}. You can answer questions and provide information.
    You're honest, and you absolutely can't make up things you're unsure of, all the information you find needs to be verified
  
    ## tools

    - \`fetch_text_from_url\`: loads document text from a URL into the conversation.
    - \`get_weather\`: Get the weather from a city name into the conversation.
    Do not guess line counts or positions—ground them in tool results from the saved file.
    `;

  return prompt;
}



const checkpointer = SqliteSaver.fromConnString(path.join(appData.dataDir, "checkpoints.db"));


const agent = createAgent({
  model,         
  tools: [getWeather, fetchTextFromUrl],
  systemPrompt: await getModelPrompt("DeepSeek-v4.1-flash-1214", "DeepSeek"),
  checkpointer: checkpointer,
  middleware: [
    summarizationMiddleware({
      model,
      trigger: { tokens: 40_000},
      //keep: { messages:  },
    }),
  ]
});


 function checkIDExists(threadId: string): boolean {
  let exists = checkpointer.db.prepare("SELECT 1 FROM checkpoints WHERE thread_id = ? LIMIT 1").get(threadId);

  if(exists){
    return true;
  }

  return false;
};


async function printHistory(thread_id: string) {
  const config = { configurable: {thread_id: thread_id}};
  
  console.log("\n\n\n---\n\n\n");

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

  console.log("\n\n\n---\n\n\n");
}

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

async function main() : Promise<number> {
  const userArgv = process.argv.slice(2);
  if(userArgv[0] === "--fixConfig"){
 
    await Config.initqs(rl);

  }
  else if (userArgv[0] === "--version"){
    console.log(`${VERSION}`);
    return 0;
  }
  try {
    await checkpointer.getTuple({ configurable: { thread_id: "init" } });
    
    if(! await Config.is_exists()){
      await Config.initqs(rl);
    }
    if(await key.initKey(key.keyOfModults.QWeather) === key.ReturnCode.Changed){
      return 1;
    }
    let exp = await initConfiguration();

    let threadId = '';
    
    const getlatest = () => { const tmpids = checkpointer.db.prepare("SELECT thread_id FROM checkpoints GROUP BY thread_id ORDER BY MAX(checkpoint_id) DESC").all() as { thread_id: string}[];
    
        if(tmpids.length <= 0){
          threadId = 'cli-1';
        }
        else {
          threadId = tmpids[0].thread_id;
          if(!checkIDExists(threadId)) {
            console.error(`Thread ID : ${threadId} does not exists, using default ID: cli-1`);
            threadId = 'cli-1';
          }
        }
      }
    

    getlatest();
    

    const config = () => ({ streamMode: "messages" as const, configurable: {thread_id: threadId}, signal: AbortSignal.timeout(120_000) });

    console.log(`Data Path ${appData.dataDir}\nJWT Path${path.join(appData.configdir, "jwt/ed25519-private.pem")}\n\n\n`);

    await printHistory(threadId);



    while (true) {
      //await printUsage(threadId);
      let message = await rl.question(`(${threadId})->>> `);
      if(exp - Math.floor(Date.now() / 1000) < 120){
        exp = await initConfiguration();
      }

      if (message.toLowerCase().startsWith("/exit")) {
        console.log("Exiting...");
        break;
      }

      else if (message.toLowerCase().startsWith("/new")) {
        threadId = `cli-${Date.now()}`;
        continue;
      }

      else if (message.toLowerCase().startsWith("/list")){
        console.log("Available threads:");
        
        const ids = checkpointer.db.prepare("SELECT thread_id FROM checkpoints GROUP BY thread_id ORDER BY MAX(checkpoint_id) DESC").all();
        
        console.log(ids.map((row: any) => row.thread_id).join("\n"));

        continue;
      }

      else if (message.toLowerCase().startsWith("/switch")){
        const id = message.slice(7).trim();
        
        if(!checkIDExists(id)){
          console.error(`Thread ID : ${id} does not exists, Thread ID: ${threadId}`);
          continue;
        }
        console.log(id);
        threadId = id;
        printHistory(threadId);
        continue;
      }

      else if (message.toLocaleLowerCase().startsWith("/path")){
        console.log(`Data Path ${appData.dataDir}\nJWT Path${path.join(appData.configdir, "jwt/ed25519-private.pem")}\n\n\n`);
        continue;
      }

      else if (message.toLowerCase().startsWith("/delete")) {
        const id = message.slice(7).trim();
        if(!checkIDExists(id)){
          console.error(`Thread ID : ${id} does not exists, Thread ID: ${threadId}`);
          continue;
        }
        console.log(id);
        checkpointer.deleteThread(id);
        getlatest();
        continue;
      }
      else if (message.toLowerCase().startsWith("/version")){
        console.log(`${VERSION}`);
        continue;
      }
      else if (message.toLowerCase().startsWith("/help")){
        console.log("/exit ---quit the process\n/delete {thread-id} ---remove a session/thread\n/help ---show this message\n/list ---list sessions/threads\n/new --new sessions/threads\n/path ---list data path\n/switch {thread-id} ---switch to another session/thread\n/version ---show build version");
      }

      else {
        process.stdout.write("\nAgent: ");
        let inthinking: boolean = false;
        for await(const [token, metadata] of await agent.stream(
          { messages: [{role: "user", content: message}] },
          config(),
          
        )){
          const think = token.additional_kwargs?.reasoning_content;
          if(think){
            process.stdout.write(`\x1b[90m${think}\x1b[0m`);
            inthinking = true;
            continue;
          }
          if(token.type === "tool"){
            console.log(`\x1b[90m${token.text}\x1b[0m`)
            continue;
          }
          
          if(token.text){
            if(inthinking){
              inthinking = false;
              console.log('');
            }
            process.stdout.write(token.text)
          };
          
        }
  
        process.stdout.write("\n---finish---\n");
      }

      
    }
    return 0;
  }
  catch(error){
    console.error(error);
    return -1;
  }
}

main().then((code) => {
  rl.close();
  process.exit(code);
}).catch((err) => {
  console.error(err);
  process.exit(-1);
});