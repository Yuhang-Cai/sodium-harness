import { tool } from "langchain";
import * as z from "zod";
import { SignJWT, importPKCS8 } from "jose";
import fs from "fs";
import * as saver from "./saver.ts"
import  path  from "node:path"
import * as config from "./jsonconfig.ts";

const Config = new config.jsonConfig;

const appData = new saver.AppDataPath;

let configuration: config.AppConfig | undefined | null;
let privateKey: CryptoKey | undefined | null;
let token: string | undefined | null;

export async function initConfiguration(): Promise<number> {
    try {
        configuration = await Config.readConfig();

        privateKey = configuration ? await importPKCS8(
            fs.readFileSync(path.join(appData.configdir, "jwt/ed25519-private.pem"), "utf-8"),
            "EdDSA"
        ) : null;
        const now = Math.floor(Date.now() / 1000);
        if (privateKey){
            token = await new SignJWT({iss: configuration.qweather.developerId, 
                sub: configuration.qweather.subjectId})
            .setProtectedHeader({alg: "EdDSA", kid: configuration.qweather.jwtId})
            .setIssuedAt(now-30)
            .setExpirationTime(now + 15*60)
            .sign(privateKey);
        }
        return now + 15 * 60;
    }
    catch (error){
        throw Error(`Can not init tools configuration. ${error}`);
    }

}













async function getHourlyForecast(lat: number, lon: number, token: string, host: string): Promise<string> {
    const url = `https://${host}/weather/v1/hourly/${lat}/${lon}?hours=24&localTime=true&lang=en`;
    // Implementation for fetching hourly forecast
    const resp = await fetch(url, {
        headers: {
            "Authorization": `Bearer ${token}`,
        },
    });

    if (!resp.ok) {
        return `Error fetching hourly forecast: ${resp.status} ${resp.statusText}`;
    }

    return await resp.text();
}

async function resolveCitytoCoords(city: string, token: string, host: string) {
    const url = `https://${host}/geo/v2/city/lookup?location=${encodeURIComponent(city)}&number=1`;
    // Implementation for resolving city to coordinates

    const resp = await fetch(url, {
        headers: {
            "Authorization": `Bearer ${token}`,
        },
    });

    if (!resp.ok) {
        return `Error resolving city to coordinates: ${resp.status} ${resp.statusText}`;
    }

    const data = await resp.json();

    if (!data.location || data.location.length === 0) {
        return `No coordinates found for city: ${city}`;
    }

    const {lat, lon, name} = data.location[0];

    return { lat: parseFloat(lat), lon: parseFloat(lon), name: name };
}

const executableForGetWeather = async ({ city }: { city: string }) => {
    if(token && configuration?.qweather.host){
        const {lat, lon, name} = await resolveCitytoCoords(city, token, configuration.qweather.host) as {lat: number, lon: number, name: string};
        const forecast = await getHourlyForecast(lat, lon, token, configuration.qweather.host);
        return `Weather forecast for ${name}:\n${forecast}`;  
    }
    else {
        return `Verify Token didn't work.`
    }
    
};

export const getWeather = tool(
  executableForGetWeather,
  {
    name: "get_weather",
    description: "Get the weather for a given city",
    schema: z.object({
      city: z.string().describe("The city to get the weather for"),
    }),
  }
);

export const fetchTextFromUrl = tool(
    async ({ url }: {url: string}): Promise<string> => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 120_000);
        try{
            const resp = await fetch(url, {
                headers: {
                    "User-Agent": "Mozilla/5.0 (compatible; quickstart-research/1.0)",
                },
                signal: controller.signal,
            });
            if (!resp.ok) {
                return `Error fetching URL: ${resp.status} ${resp.statusText}`;
            }
            return await resp.text();
        }
        catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            return `Error fetching URL: ${msg}`;
        }
        finally {
            clearTimeout(timeoutId);
        }
    },
    {
        name: "fetch_text_from_url",
        description: "Fetches the text content from a given URL. Returns an error message if the fetch fails.",
        schema: z.object({url: z.string().url()}),
    }
);
