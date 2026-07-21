import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { ParentRouter } from './ParentRouter';

const ParentRoutes: React.FC = () => (
  <Routes>
    <Route path="/*" element={<ParentRouter />} />
  </Routes>
);

export default ParentRoutes;
