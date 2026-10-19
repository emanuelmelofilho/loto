// frontend/src/pages/Estatisticas.jsx
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend
} from 'recharts';

const Graficos = () => {
  const [frequencia, setFrequencia] = useState([]);

  useEffect(() => {
    axios.get('/api/estatisticas').then(res => {
      const freqData = Object.entries(res.data.frequencia).map(([num, count]) => ({
        numero: num,
        frequencia: count
      }));
      setFrequencia(freqData);
    });
  }, []);

  return (
    <div>
      <h1>Estatísticas</h1>

      <h2>Frequência dos Números</h2>
      <ResponsiveContainer width="100%" height={400}>
        <BarChart data={frequencia} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="numero" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Bar dataKey="frequencia" fill="#8884d8" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default Graficos;