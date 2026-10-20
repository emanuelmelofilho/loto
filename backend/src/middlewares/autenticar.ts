import { NextFunction, Request, Response } from "express";
import { ehAdmin, emailConfirmado } from "../acesso";
import { UsuariosRepository } from "../repositories/UsuariosRepository";
import { AuthService } from "../services/AuthService";

export function criarMiddlewareAutenticacao(authService: AuthService, usuariosRepository: UsuariosRepository) {
  return (req: Request, res: Response, next: NextFunction) => {
    const [tipo, token] = (req.headers.authorization || "").split(" ");
    const payload = tipo === "Bearer" && token ? authService.verificarToken(token) : null;
    const usuario = payload ? usuariosRepository.buscarPorId(payload.sub) : undefined;

    if (!usuario || !emailConfirmado(usuario)) {
      return res.status(401).json({ error: "Sessão inválida ou expirada. Faça login novamente." });
    }

    res.locals.usuario = usuario;
    return next();
  };
}

export function somenteAdmin(_req: Request, res: Response, next: NextFunction) {
  if (!ehAdmin(res.locals.usuario)) {
    return res.status(403).json({ error: "Acesso restrito ao administrador." });
  }
  return next();
}
