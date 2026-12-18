import { createContext } from "react";

// Kept in its own module so AuthContext.jsx only exports a component
// (required for React Fast Refresh).
export const AuthContext = createContext();
