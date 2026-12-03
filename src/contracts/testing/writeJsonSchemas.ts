// `pnpm gen:json-schemas`: writes holdline's JSON Schemas into json/, at the repository root. It
// takes no argument and reads no environment.
import { fileURLToPath } from "node:url";
import { holdline } from "../holdline.js";
import { writeJsonSchemaFiles } from "./jsonSchemaFiles.js";

writeJsonSchemaFiles(holdline, fileURLToPath(new URL("../../../json", import.meta.url)));
