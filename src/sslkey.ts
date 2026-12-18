import path from "node:path"
import fs from "node:fs/promises"
import { promisify } from "node:util"
import * as saver from "./saver.ts"
import { better } from "./better.ts"
import { builtinModules } from "node:module";
const {
  createPrivateKey, createPublicKey, generateKeyPair,
} = await import('node:crypto');
const appData = new saver.AppDataPath;
const bet = new better;

export enum ReturnCode {
    Changed = 1,
    errNothing = 0,
    None = 2
};

export enum keyOfModults {
    QWeather = 0,
}

export async function initKey(modult: keyOfModults): Promise<ReturnCode>{
    switch (modult){
        case (keyOfModults.QWeather): {
            if(! await bet.exists(path.join(appData.configdir, "jwt/ed25519-private.pem"))){
                console.log(`Private key does not exists ${path.join(appData.configdir, "jwt/ed25519-private.pem")}`);

                const generated = await promisify(generateKeyPair)('ed25519');

                const privatePem: string = generated.privateKey.export({format: 'pem', type: 'pkcs8'});
                const publicPem: string = generated.publicKey.export({format: 'pem', type: 'spki'});

                console.log(`Created new private key and public key\n{PrivatePem Hidden} \n${publicPem}\n`);
                
                await fs.writeFile(path.join(appData.configdir, "jwt/ed25519-private.pem"), privatePem, "utf-8");
                await fs.writeFile(path.join(appData.configdir, "jwt/ed25519-public.pem"), publicPem, "utf-8");
                console.log(`Created files: ${path.join(appData.configdir, "jwt/ed25519-private.pem")} - ${path.join(appData.configdir, "jwt/ed25519-public.pem")}`);
                console.log("Please upload the public key to QWeather Console:");
                console.log("1. Go to Console -> Project Management, select your project");
                console.log("2. Click 'Add Credential', choose 'JSON Web Token'");
                console.log("3. Paste the entire content of ed25519-public.pem into the public key field");
                console.log("4. Save and record the Credential ID (kid) and Project ID (sub)");
                
                return ReturnCode.Changed;
            }
            else {
                return ReturnCode.None;
            }
        //break is unused
        }
        default : {
            return ReturnCode.errNothing;
        }

    }
    

}



