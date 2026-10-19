import { NextFunction, Request, Response } from "express";
import { UsuariosRepository } from "../repositories/UsuariosRepository";
import { AuthService } from "../services/AuthService";

export function criarMiddlewareAutenticacao(authService: AuthService, usuariosRepository: UsuariosRepository) {
  return (req: Request, res: Response, next: NextFunction) => {
    const [tipo, token] = (req.headers.authorization || "").split(" ");
    const payload = tipo === "Bearer" && token ? authService.verificarToken(token) : null;
    const usuario = payload ? usuariosRepository.buscarPorId(payload.sub) : undefined;

    if (!usuario) {
      return res.status(401).json({ error: "Sessão inválida ou expirada. Faça login novamente." });
    }

    res.locals.usuario = usuario;
    return next();
  };
}
