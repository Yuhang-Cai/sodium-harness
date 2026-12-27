import "dotenv/config";


import * as  readline from "readline/promises";
import path from "node:path"

import { readMultiline } from "@toiroakr/read-multiline";
//Self

import * as Agent from "./agent.ts"

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false,
});












async function main() : Promise<number> {
  const userArgv = process.argv.slice(2);
  if(userArgv[0] === "--fixConfig"){
 
    await Agent.Config.initqs(rl);

  }
  else if (userArgv[0] === "--version"){
    console.log(`${Agent.VERSION}`);
    return 0;
  }
  try {
    await Agent.setup(rl);
    

    

    console.log(`Data Path ${Agent.appData.dataDir}\nJWT Path${path.join(Agent.appData.configdir, "jwt/ed25519-private.pem")}\n\n\n`);

    await Agent.printHistory(Agent.threadId);



    while (true) {
      //await printUsage(threadId);
      const  [message, error] = await readMultiline(`(${Agent.threadId}) < `);
      if(error){
        return 1;
      }

      Agent.checkJWT();

      if (message.toLowerCase().startsWith("/exit")) {
        console.log("Exiting...");
        break;
      }

      else if (message.toLowerCase().startsWith("/new")) {
        Agent.newtd();
        continue;
      }

      else if (message.toLowerCase().startsWith("/list")){
        console.log("Available threads:");
        
        const ids = Agent.getList();
        
        console.log(ids.map((row: any) => row.thread_id).join("\n"));

        continue;
      }

      else if (message.toLowerCase().startsWith("/switch")){
        const id = message.slice(7).trim();
        if(!Agent.switchtoId(id)){
          console.error(`Thread ID : ${id} does not exists, Thread ID: ${id}`);
          continue;
        }
      
        console.log(Agent.threadId);
       
        await Agent.printHistory(Agent.threadId);
        continue;
      }

      else if (message.toLocaleLowerCase().startsWith("/path")){
        console.log(`Data Path ${Agent.appData.dataDir}\nJWT Path${path.join(Agent.appData.configdir, "jwt/ed25519-private.pem")}\n\n\n`);
        continue;
      }

      else if (message.toLowerCase().startsWith("/delete")) {
        const id = message.slice(7).trim();
        if(!Agent.deletetd(id)){
           console.error(`Thread ID : ${id} does not exists, Thread ID: ${Agent.threadId}`);
        }
        continue;
      }
      else if (message.toLowerCase().startsWith("/version")){
        console.log(`${Agent.VERSION}`);
        continue;
      }
      else if (message.toLowerCase().startsWith("/help")){
        console.log("/exit ---quit the process\n/delete {thread-id} ---remove a session/thread\n/help ---show this message\n/list ---list sessions/threads\n/new --new sessions/threads\n/path ---list data path\n/switch {thread-id} ---switch to another session/thread\n/version ---show build version\n/enablespecial [true/false] ---enable something special.");
      }
      else if (message.toLowerCase().startsWith("/enablespecial")){
        const swch = message.slice(14).trim();
        if(swch.toLocaleLowerCase() === "true"){
          Agent.enablespecial(true);
        }
        else if (swch.toLocaleLowerCase() === "false"){
          Agent.enablespecial(false);
        }
        else {
          console.warn(`unknown option ${swch}`);
        }
        continue;
      }

      else {
        process.stdout.write("\nAgent: ");
        let inthinking: boolean = false;

   


        for await(const [token, metadata] of await Agent.agent.stream(
          { messages: [{role: "user", content: message}] },
          { streamMode: "messages" as const,
             configurable: {thread_id: Agent.threadId}, 
             signal: AbortSignal.timeout(120_000) }
          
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