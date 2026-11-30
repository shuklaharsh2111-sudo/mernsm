import {
  createContext,
  useContext,
  useEffect,
  useState
} from 'react';
import api from './api';
const AuthContext = createContext(null);
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banned, setBanned] = useState(null);
  const [isImpersonating, setIsImpersonating] = useState(false);
  const [impersonator, setImpersonator] = useState(null);
  const fetchUser = async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data.user);
      setIsImpersonating(Boolean(response.data.isImpersonating));
      setImpersonator(response.data.impersonator || null);
      return response.data.user;
    } catch (err) {
      setUser(null);
      setIsImpersonating(false);
      setImpersonator(null);
      if (err.response?.data?.code === 'ACCOUNT_BANNED') {
        setBanned(err.response.data);
      }
      return null;
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    fetchUser();
  }, []);
  useEffect(() => {
    const onBanned = (e) => {
      setUser(null);
      setIsImpersonating(false);
      setImpersonator(null);
      setBanned(
        e.detail || { message: 'Your account has been banned.' }
      );
    };
    window.addEventListener('account-banned', onBanned);
    return () => {
      window.removeEventListener('account-banned', onBanned);
    };
  }, []);
  const getPosition = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('This browser does not support location access.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy
          }),
        (err) =>
          reject(
            new Error(
              err.code === err.PERMISSION_DENIED
                ? 'Location access was blocked. Allow location for this site in your browser settings, then try again.'
                : 'Could not get your location. Please try again.'
            )
          ),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  const login = async (email, password) => {
    let position = {};
    let positionError = null;
    try {
      position = await getPosition();
    } catch (err) {
      positionError = err;
    }
    let response;
    try {
      response = await api.post('/auth/login', {
        email,
        password,
        ...position
      });
    } catch (err) {
      if (
        err.response?.data?.code === 'LOCATION_REQUIRED' &&
        positionError
      ) {
        err.response.data.message = positionError.message;
      }
      throw err;
    }
    setUser(response.data.user);
    setIsImpersonating(false);
    setImpersonator(null);
    setBanned(null);
    return response.data.user;
  };
  const startImpersonation = async (employee) => {
    const response = await api.post('/superadmin/impersonate', {
      id: employee.id,
      role: String(employee.role).toLowerCase()
    });
    const updatedUser = await fetchUser();
    if (!updatedUser) {
      throw new Error('Unable to load the employee session.');
    }
    return updatedUser;
  };
  const stopImpersonation = async () => {
    await api.post('/auth/impersonation/stop');
    const restoredUser = await fetchUser();
    if (!restoredUser) {
      throw new Error('Unable to restore the Superadmin session.');
    }
    return restoredUser;
  };
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      setIsImpersonating(false);
      setImpersonator(null);
      setBanned(null);
    }
  };
  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        banned,
        isImpersonating,
        impersonator,
        clearBanned: () => setBanned(null),
        login,
        logout,
        fetchUser,
        startImpersonation,
        stopImpersonation
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
export const useAuth = () => {
  return useContext(AuthContext);
};
