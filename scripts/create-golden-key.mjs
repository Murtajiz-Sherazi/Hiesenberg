import {randomBytes,scryptSync} from "node:crypto";
const key=process.argv[2];if(!key||!/^[0-9!@#$%^&*()_+={}\[\]:;,.?/-]{8,16}$/.test(key)){console.error("Usage: node scripts/create-golden-key.mjs '12-to-16-digit/symbol-key' (no letters)");process.exit(1)}
const salt=randomBytes(24).toString("hex");console.log("HEISENBERG_KEY_SALT="+salt);console.log("HEISENBERG_KEY_HASH="+scryptSync(key,salt,64).toString("hex"));console.log("HEISENBERG_SESSION_SECRET="+randomBytes(48).toString("hex"));
