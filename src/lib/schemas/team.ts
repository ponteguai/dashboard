import { z } from "zod";
import { INVITE_ROLES } from "@/lib/domain/team";
import { ROLES } from "@/lib/api/types";
import { EMAIL_RE, uuidField } from "./common";

export const inviteSchema = z.object({
  email: z
    .string({ error: "E-mail: campo obrigatório." })
    .trim()
    .toLowerCase()
    .min(1, "E-mail: campo obrigatório.")
    .max(254, "E-mail: use no máximo 254 caracteres.")
    .refine((value) => EMAIL_RE.test(value), "E-mail: informe um endereço válido."),
  role: z.enum(INVITE_ROLES as unknown as [string, ...string[]], { error: "Função: escolha administrador, operador ou suporte." }),
});

export const changeRoleSchema = z.object({
  membershipId: uuidField("Membro"),
  role: z.enum(ROLES, { error: "Função inválida." }),
});
