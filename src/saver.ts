import { projectDirs } from "os-user-dirs"
import  path  from "node:path"
import  fs  from "node:fs"
import { z } from "zod";
import { DatabaseSync } from "node:sqlite";
import { UsageMetadataStream } from "@langchain/core/language_models/stream";




export class AppDataPath  {
    private userDirs;
    public configdir: string;
    public dataDir: string;

    constructor () {
      
        this.userDirs = projectDirs("sodium-harness");
        this.configdir = this.userDirs.config;
        this.dataDir = this.userDirs.data;
        !(fs.existsSync(this.dataDir)) ? fs.mkdirSync(this.dataDir, {recursive: true}) : null;
        !(fs.existsSync(this.configdir)) ? fs.mkdirSync(this.configdir, {recursive: true}) : null;
    }


}

//unuse part, that is for the future capacity --- usage database
const appData = new AppDataPath;
export const baseUsage = z.object({
    input: z.number,
    output: z.number,
    total: z.number,
    cache: z.number,
});
export type usages = z.infer<typeof baseUsage>;

export class usageDB {
    //
    usage: usages
    db: DatabaseSync
    constructor() {
        this.usage = {
            input: 0,
            output: 0,
            total: 0,
            cache: 0,
        };
        this.db = new DatabaseSync(path.join(appData.dataDir, "usage.db"));
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS usage (
                id INTEGER PRIMARY KEY,
                input INTEGER NOT NULL,
                output INTEGER NOT NULL,
                total INTEGER NOT NULL,
                cache INTEGER NOT NULL,
            );
        `);
    }

    public update(threadId: number){
        
    }
}; 





