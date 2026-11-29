import { useEffect, useState } from 'react';
import api from './lib/api';

function App() {
  const [status, setStatus] = useState('Checking backend...');
  const [error, setError] = useState('');

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await api.get('/health');
        setStatus(response.data.message);
      } catch (err) {
        setError(err.message);
        setStatus('Backend connection failed');
      }
    };

    checkBackend();
  }, []);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4">
      <h1 className="text-3xl font-bold">EventHub</h1>
      <p>Backend Status: {status}</p>
      {error && <p className="text-red-500">{error}</p>}
    </main>
  );
}

export default App;