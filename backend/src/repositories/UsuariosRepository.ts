import crypto from "crypto";
import fs from "fs";
import { Usuario, UsuarioPublico } from "../types/Usuario";

export class UsuariosRepository {
  constructor(private readonly filePath: string) {}

  listar(): Usuario[] {
    if (!fs.existsSync(this.filePath)) return [];

    try {
      const dados = JSON.parse(fs.readFileSync(this.filePath, "utf-8"));
      return Array.isArray(dados) ? dados : [];
    } catch (error) {
      console.error("Erro ao ler usuários:", error);
      return [];
    }
  }

  salvar(usuarios: Usuario[]): void {
    fs.writeFileSync(this.filePath, JSON.stringify(usuarios, null, 2), { mode: 0o600 });
  }

  buscarPorId(id: string): Usuario | undefined {
    return this.listar().find((usuario) => usuario.id === id);
  }

  buscarPorEmail(email: string): Usuario | undefined {
    const normalizado = email.trim().toLowerCase();
    return this.listar().find((usuario) => usuario.email === normalizado);
  }

  criar(nome: string, email: string, senhaHash: string): Usuario {
    const usuario: Usuario = {
      id: crypto.randomUUID(),
      nome: nome.trim(),
      email: email.trim().toLowerCase(),
      senhaHash,
      criadoEm: new Date().toISOString(),
    };
    this.salvar([...this.listar(), usuario]);
    return usuario;
  }

  atualizar(id: string, dados: Partial<Pick<Usuario, "nome" | "email" | "senhaHash">>): Usuario | undefined {
    const usuarios = this.listar();
    const indice = usuarios.findIndex((usuario) => usuario.id === id);
    if (indice === -1) return undefined;

    usuarios[indice] = { ...usuarios[indice], ...dados, atualizadoEm: new Date().toISOString() };
    this.salvar(usuarios);
    return usuarios[indice];
  }

  static publico(usuario: Usuario): UsuarioPublico {
    return { id: usuario.id, nome: usuario.nome, email: usuario.email };
  }
}
