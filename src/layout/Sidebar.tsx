import { useState } from 'react'
import clsx from 'clsx';
import { FaHome, FaBuilding, FaChartPie, FaCog, FaSignOutAlt } from 'react-icons/fa';
import Navbar from '../Components/Navbar/Navbar';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
export default function Sidebar() {
    const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
    const { logout, user } = useAuth();
    const navigate = useNavigate();
    
    const toggleSidebar = () => {
        setIsSidebarExpanded(!isSidebarExpanded);
      };
    
    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };
      
 const menuItems = [
  {
    id: 1,
    icon: <FaHome />,
    text: 'Dashboard',
    to: 'dashboard'
  },
  {
    id: 2,
    icon: <FaBuilding  />,
    text: 'Properties',
    to: 'properties'
  },
  
  {
    id: 2,
    icon: <FaChartPie  />,
    text: 'Report List',
    to: '/list-reports'
  },
  {
    id: 3,
    icon: <FaCog />,
    text: 'Admin',
    to: 'admin'
  }
  // {
  //   id: 3,
  //   icon: <FaUser />,
  //   text: 'Publishers',
  //   to: 'publishers'
  // },
  // {
  //   id: 4,
  //   icon: <FaThLarge />,
  //   text: 'Authors',
  //   to: 'authors'
  // },
  // {
  //   id: 5,
  //   icon: <FaBook />,
  //   text: 'Subjects',
  //   to: 'subjects'
  // },
  // {
  //   id: 6,
  //   icon: <FaBookReader />,
  //   text: 'Books',
  //   to: 'books'
  // },
  // {
  //   id: 7,
  //   icon: <FaCalendarAlt />,
  //   text: 'Book Lending',
  //   to: 'book-lending'
  // },
];
  return (
    <div className={clsx("sidebar", isSidebarExpanded ? 'expanded' : 'shrunken')}>
    <div className="sidebar-content" style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="sidebar-branding">Energy audit System</div>
      <div style={{ flex: 1 }}><Navbar menuItems={menuItems}/></div>
      <div style={{ 
        marginTop: "auto", 
        padding: "20px 10px", 
        borderTop: "1px solid rgba(255,255,255,0.1)",
        display: "flex",
        flexDirection: "column",
        gap: "10px"
      }}>
        {user && (
          <div style={{ 
            padding: "10px", 
            fontSize: "14px", 
            color: "#a9b7d0",
            wordBreak: "break-word"
          }}>
            {isSidebarExpanded ? user.name : user.name.charAt(0).toUpperCase()}
          </div>
        )}
        <button
          onClick={handleLogout}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "10px 15px",
            backgroundColor: "#dc3545",
            color: "white",
            border: "none",
            borderRadius: "4px",
            cursor: "pointer",
            width: "100%",
            justifyContent: isSidebarExpanded ? "flex-start" : "center",
            fontSize: "14px"
          }}
          title={!isSidebarExpanded ? "Logout" : ""}
        >
          <FaSignOutAlt />
          {isSidebarExpanded && <span>Logout</span>}
        </button>
      </div>
    </div>
  </div>
  )
}
