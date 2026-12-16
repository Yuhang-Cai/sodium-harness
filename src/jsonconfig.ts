import { z } from "zod"
import fs from "node:fs/promises"
import * as saver from "./saver.ts"
import path from "node:path"
import  readline  from "readline/promises"

export const AppConfigSchema = z.object({
    qweather: z.object({
        developerId: z.string(),
        subjectId: z.string(),
        jwtId: z.string(),
        host: z.string(),
        version: z.string(),
    }),
});

const AppData = new saver.AppDataPath;

export type AppConfig = z.infer<typeof AppConfigSchema>;
export class jsonConfig {


    public constructor () {

    }

    public verifyJsonConfig(text: string) {
        const tmpres = AppConfigSchema.safeParse(JSON.parse(text));

        if(!tmpres.success){
            throw Error(`Have error from config.json, try run --fixConfig to fix${tmpres.error.issues}`);
        }
        else {
            return tmpres.data;
        }
    }

    public async readConfig(): Promise<AppConfig>{
        try{
            const text = await fs.readFile(path.join(AppData.configdir, "config.json"), "utf-8");

            return this.verifyJsonConfig(text);
            
       
        }
        catch (error) {
            throw error;
        }
    }

    public async writeConfig(data: AppConfig): Promise<void> {
        const validated = AppConfigSchema.parse(data);

        await fs.mkdir(AppData.configdir, { recursive: true});

        await fs.writeFile(path.join(AppData.configdir, "config.json"), JSON.stringify(validated), "utf-8");

    }

    public async exists(): Promise<boolean> {
        try{
            await fs.access(path.join(AppData.configdir, "config.json"), fs.constants.F_OK);
            
            return true;
        }
        catch (e) {
            return false;
        }
    }

    public printModults(): void {
        console.log("qweather");
    }

    public async initqs(rl: readline.Interface): Promise<void> {
       

        this.printModults();
        const choice = await rl.question("Enter modult's name> ")
        
        switch (choice.toLowerCase().trim()) {
            case "qweather" : {
                const devId: string = await rl.question("Enter QWeather Developer ID> ");
                const subId: string = await rl.question("Enter QWeather Subject ID> ");
                const jId: string = await rl.question("Enter QWeather JWT ID> ");
                const ht: string = await rl.question("Enter QWeather API host> ");
                const Con: AppConfig = {
                    qweather: {
                        developerId: devId,
                        subjectId: subId,
                        jwtId: jId, 
                        host: ht,
                        version: "1.00"
                    },
                }
                await this.writeConfig(Con);
                if(! await this.exists()){
                    throw Error(`Failed to initialise config.json: 
                        ${path.join(AppData.configdir, "config.json")}`);
                }
                break;
            }
            default : {
                console.warn("Didn't find current modult");
                break;
            }
        }
    }
}