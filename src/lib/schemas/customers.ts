import { z } from "zod";
import { clearablePattern, EMAIL_RE, optionalPattern, PHONE_RE, requiredText } from "./common";

const kind = z.enum(["retail", "wholesale"], { error: "Tipo: escolha varejo ou atacado." });
const phoneMessage = "Telefone: use de 8 a 20 dígitos, com + e separadores opcionais.";
const emailMessage = "E-mail: informe um endereço válido.";

export const createCustomerSchema = z.object({
  name: requiredText("Nome", 200),
  phone: optionalPattern("Telefone", PHONE_RE, phoneMessage, 20),
  email: optionalPattern("E-mail", EMAIL_RE, emailMessage, 254),
  kind,
});

export const updateCustomerSchema = z.object({
  name: requiredText("Nome", 200),
  phone: clearablePattern("Telefone", PHONE_RE, phoneMessage, 20),
  email: clearablePattern("E-mail", EMAIL_RE, emailMessage, 254),
  kind,
});
