import React from "react";
import { Link } from "react-router-dom";
import "./navbar.css";
const Navbar: React.FC<{ menuItems: any }> = ({ menuItems }) => {
  return (
    <ul className="menu">
      {menuItems.map((menuItem: any) => (
        <li key={menuItem.to} className="menu-item">
          <Link className='menu-link flex' to={menuItem.to}>
            {menuItem.icon}
            <span className="menu-text">{menuItem.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
};

export default Navbar;
