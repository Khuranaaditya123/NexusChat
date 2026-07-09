import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { authAPI, userAPI } from '../../services/api';
import socketService from '../../services/socket';
import toast from 'react-hot-toast';

// ─── Thunks ───────────────────────────────────────────────────────────────────
export const sendOTP = createAsyncThunk('auth/sendOTP', async (phone, { rejectWithValue }) => {
  try {
    const { data } = await authAPI.sendOTP(phone);
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data || { message: 'Failed to send OTP' });
  }
});

export const verifyOTP = createAsyncThunk('auth/verifyOTP', async (payload, { rejectWithValue }) => {
  try {
    const { data } = await authAPI.verifyOTP(payload);
    if (data.success) {
      localStorage.setItem('accessToken', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      localStorage.setItem('deviceId', data.deviceId);
    }
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data || { message: 'Verification failed' });
  }
});

export const setupProfile = createAsyncThunk('auth/setupProfile', async (profileData, { rejectWithValue }) => {
  try {
    const { data } = await authAPI.setupProfile(profileData);
    return data;
  } catch (err) {
    return rejectWithValue(err.response?.data || { message: 'Profile setup failed' });
  }
});

export const fetchMe = createAsyncThunk('auth/fetchMe', async (_, { rejectWithValue }) => {
  try {
    const { data } = await userAPI.getMe();
    return data.user;
  } catch (err) {
    return rejectWithValue(err.response?.data);
  }
});

export const logout = createAsyncThunk('auth/logout', async (logoutAll = false) => {
  try {
    if (logoutAll) await authAPI.logoutAll();
    else await authAPI.logout();
  } catch (_) {}
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('deviceId');
  socketService.disconnect();
});

// ─── Slice ────────────────────────────────────────────────────────────────────
const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    isAuthenticated: false,
    isLoading: false,
    isInitialized: false,
    otpSent: false,
    otpPhone: null,
    error: null,
    otpError: null,
    needsProfileSetup: false,
  },
  reducers: {
    clearError: (state) => { state.error = null; state.otpError = null; },
    setUser: (state, action) => { state.user = action.payload; state.isAuthenticated = true; },
    resetOTP: (state) => { state.otpSent = false; state.otpPhone = null; state.otpError = null; },
    updateUser: (state, action) => {
      if (state.user) state.user = { ...state.user, ...action.payload };
    },
  },
  extraReducers: (builder) => {
    // sendOTP
    builder
      .addCase(sendOTP.pending, (state) => { state.isLoading = true; state.otpError = null; })
      .addCase(sendOTP.fulfilled, (state, action) => {
        state.isLoading = false;
        state.otpSent = true;
        toast.success('Verification code sent!');
      })
      .addCase(sendOTP.rejected, (state, action) => {
        state.isLoading = false;
        state.otpError = action.payload?.message || 'Failed to send code';
        toast.error(state.otpError);
      });

    // verifyOTP
    builder
      .addCase(verifyOTP.pending, (state) => { state.isLoading = true; state.error = null; })
      .addCase(verifyOTP.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isAuthenticated = true;
        state.user = action.payload.user;
        state.needsProfileSetup = action.payload.needsProfileSetup;
        state.otpSent = false;
        if (action.payload.isNewUser) toast.success('Welcome to Nexus! 🚀');
        else toast.success('Welcome back!');
      })
      .addCase(verifyOTP.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload?.message || 'Invalid code';
      });

    // setupProfile
    builder
      .addCase(setupProfile.pending, (state) => { state.isLoading = true; })
      .addCase(setupProfile.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user;
        state.needsProfileSetup = false;
        toast.success('Profile created!');
      })
      .addCase(setupProfile.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload?.message;
        toast.error(state.error || 'Setup failed');
      });

    // fetchMe
    builder
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isAuthenticated = true;
        state.isInitialized = true;
      })
      .addCase(fetchMe.rejected, (state) => {
        state.isAuthenticated = false;
        state.isInitialized = true;
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
      });

    // logout
    builder.addCase(logout.fulfilled, (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.needsProfileSetup = false;
    });
  },
});

export const { clearError, setUser, resetOTP, updateUser } = authSlice.actions;
export default authSlice.reducer;
