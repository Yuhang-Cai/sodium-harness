import { projectDirs } from "os-user-dirs"
import  path  from "node:path"
import  fs  from "node:fs"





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


