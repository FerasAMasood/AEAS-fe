import React from 'react';
import { Link } from 'react-router-dom';
import EnergySourceList from '../ListPages/EnergySourceList';

const ManageEnergySources = () => {
  return (
    <div>
      <h1>Manage Energy Sources</h1>
      <Link to="/admin">Back to Admin</Link>
      <p><Link to="/admin/energy-sources/add">Add Energy Source</Link></p>
      <EnergySourceList />
    </div>
  );
};

export default ManageEnergySources;
