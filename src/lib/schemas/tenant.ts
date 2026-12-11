import { z } from "zod";
import { requiredText } from "./common";

export const createTenantSchema = z.object({ name: requiredText("Nome da empresa", 120, 2) });
