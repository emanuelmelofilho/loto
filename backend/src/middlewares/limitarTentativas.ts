import { NextFunction, Request, Response } from "express";

// Contagem em memória por IP e rota: suficiente para um único processo, zera ao reiniciar.
export function limitarTentativas(maximo: number, janelaMs: number) {
  const tentativas = new Map<string, { total: number; reiniciaEm: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const agora = Date.now();
    const chave = `${req.ip}:${req.path}`;
    const atual = tentativas.get(chave);

    if (!atual || atual.reiniciaEm <= agora) {
      tentativas.set(chave, { total: 1, reiniciaEm: agora + janelaMs });
      if (tentativas.size > 10_000) {
        for (const [outra, valor] of tentativas) if (valor.reiniciaEm <= agora) tentativas.delete(outra);
      }
      return next();
    }

    if (atual.total >= maximo) {
      res.setHeader("Retry-After", Math.ceil((atual.reiniciaEm - agora) / 1000));
      return res.status(429).json({ error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." });
    }
    atual.total++;
    return next();
  };
}
