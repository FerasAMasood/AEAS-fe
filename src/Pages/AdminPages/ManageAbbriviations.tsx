import React from 'react';
import { Link } from 'react-router-dom';
import AbbreviationList from '../ListPages/AbbriviationList';

const ManageAbbriviations = () => {
  return (
    <div>
      <h1>Manage Device Categories</h1>
      <Link to="/admin">Back to Admin</Link>
      <p><Link to="/admin/abbreviations/add">Add Abbrivation</Link></p>
            <AbbreviationList/>
    </div>
  );
};

export default ManageAbbriviations;
