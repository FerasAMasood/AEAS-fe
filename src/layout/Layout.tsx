import React from "react";
import Sidebar from "./Sidebar";
import Footer from "./Footer";
import Breadcrumbs from "./Breadcrumbs";
import { useAuth } from "../contexts/AuthContext";
import { useLocation } from "react-router-dom";
import "./Layout.css"; 

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  
  // Don't show layout for auth pages
  const isAuthPage = location.pathname === "/login";
  
  if (isAuthPage) {
    return <>{children}</>;
  }

  if (loading) {
    return <div className="page"><p>Loading...</p></div>;
  }

  return (
    <div className={`layout`}>
      {isAuthenticated && <Sidebar />}
      <div className="main-content">
        {isAuthenticated && <Breadcrumbs/>}
        <main className="content">{children}</main>
        {isAuthenticated && <Footer/>}
      </div>
    </div>
  );
};

export default Layout;
