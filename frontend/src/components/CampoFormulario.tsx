// frontend/src/components/CampoFormulario.tsx
import React from 'react';

type Props = {
  rotulo: string;
  tipo?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  autoComplete?: string;
  obrigatorio?: boolean;
};

const CampoFormulario = ({ rotulo, tipo = 'text', valor, aoMudar, autoComplete, obrigatorio = true }: Props) => (
  <label className="block mb-4">
    <span className="block mb-1.5 text-sm font-medium text-slate-700">{rotulo}</span>
    <input
      type={tipo}
      value={valor}
      onChange={(e) => aoMudar(e.target.value)}
      autoComplete={autoComplete}
      required={obrigatorio}
      className="campo"
    />
  </label>
);

export default CampoFormulario;
