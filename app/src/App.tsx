import { useEffect } from 'react';
import { useAuthStore } from './stores/authStore';
import AuthGate from './components/AuthGate';

const App = () => {
  const { init } = useAuthStore();

  useEffect(() => {
    init();
  }, [init]);

  return (
    <div className="app">
      <AuthGate />
    </div>
  );
};

export default App;
