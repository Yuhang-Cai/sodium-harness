import asyncfs from "node:fs/promises"

export class better {
    constructor () { null; }
    public async exists(url: string): Promise<boolean>{
        try{
            await asyncfs.access(url, asyncfs.constants.F_OK);
            return true;
        }
        catch(e){
            return false;
        }
    }
}