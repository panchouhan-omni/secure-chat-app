import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export type ConnectionState = "connected" | "reconnecting" | "offline";

interface State {
  status: ConnectionState;
  lastHeartbeatAt: number | null;
}

const initialState: State = {
  status: "offline",
  lastHeartbeatAt: null,
};

const connectionSlice = createSlice({
  name: "connection",
  initialState,
  reducers: {
    setStatus(state, action: PayloadAction<ConnectionState>) {
      state.status = action.payload;
    },
    heartbeat(state) {
      state.lastHeartbeatAt = Date.now();
    },
  },
});

export const { setStatus, heartbeat } = connectionSlice.actions;
export const connectionReducer = connectionSlice.reducer;

