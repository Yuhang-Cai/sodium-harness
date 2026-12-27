// src/table-read.ts
import { createDecipheriv, scryptSync } from "node:crypto";
import { inflateSync } from "node:zlib";
import { SLOT } from "./asset-table.js";
import {readFileSync} from "node:fs";

const saltt = readFileSync("./scripts/random-1.txt", "utf-8");
const keyy = readFileSync("./scripts/random-2.txt", "utf-8");



const SALT = Buffer.from(saltt); 
const KEY = scryptSync(keyy, SALT, 32);

export function openSlot(): string {
  const iv = Buffer.from(SLOT.iv, "base64");
  const tag = Buffer.from(SLOT.tag, "base64");
  const data = Buffer.from(SLOT.data, "base64");

  const decipher = createDecipheriv("aes-256-gcm", KEY, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(data), decipher.final()]);
  return plain.toString("utf8");
}

console.error(openSlot());