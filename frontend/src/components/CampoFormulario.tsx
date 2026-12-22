// frontend/src/components/CampoFormulario.tsx
import React, { useState } from 'react';
import { FaEye, FaEyeSlash } from 'react-icons/fa';

type Props = {
  rotulo: string;
  tipo?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  autoComplete?: string;
  obrigatorio?: boolean;
};

const CampoFormulario = ({ rotulo, tipo = 'text', valor, aoMudar, autoComplete, obrigatorio = true }: Props) => {
  const ehSenha = tipo === 'password';
  const [senhaVisivel, setSenhaVisivel] = useState(false);

  return (
    <label className="block mb-4">
      <span className="block mb-1.5 text-sm font-medium text-slate-700">{rotulo}</span>
      <span className="relative block">
        <input
          type={ehSenha && senhaVisivel ? 'text' : tipo}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          autoComplete={autoComplete}
          required={obrigatorio}
          className={`campo${ehSenha ? ' pr-10' : ''}`}
        />
        {ehSenha && (
          <button
            type="button"
            onClick={() => setSenhaVisivel((visivel) => !visivel)}
            aria-label={senhaVisivel ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={senhaVisivel}
            title={senhaVisivel ? 'Ocultar senha' : 'Mostrar senha'}
            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:text-slate-700"
          >
            {senhaVisivel ? <FaEyeSlash /> : <FaEye />}
          </button>
        )}
      </span>
    </label>
  );
};

export default CampoFormulario;
