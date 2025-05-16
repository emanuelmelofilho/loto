// frontend/src/pages/UploadResultados.tsx
import React, { useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';

const UploadResultados = () => {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [status, setStatus] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setArquivo(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!arquivo) {
      alert('Selecione um arquivo para enviar.');
      return;
    }

    const formData = new FormData();
    formData.append('arquivo', arquivo);

    try {
      const res = await axios.post('/upload-resultados', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      setStatus(`✅ Upload realizado com sucesso. Total de concursos: ${res.data.total}`);
    } catch (err) {
      setStatus('❌ Erro ao enviar o arquivo.');
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Upload de Resultados</h1>

      <div className="mb-4">
        <Link to="/estatisticas" className="text-blue-600 hover:underline mr-4">
          ← Voltar para Estatísticas
        </Link>
      </div>

      <input type="file" accept=".xlsx" onChange={handleChange} className="mb-4" />

      <button
        onClick={handleUpload}
        className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
      >
        Enviar Planilha
      </button>

      {status && <p className="mt-4 text-sm text-gray-700">{status}</p>}
    </div>
  );
};

export default UploadResultados;