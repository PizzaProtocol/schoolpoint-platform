import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { StudentRouter } from './StudentRouter';

const StudentRoutes: React.FC = () => (
  <Routes>
    <Route path="/*" element={<StudentRouter />} />
  </Routes>
);

export default StudentRoutes;
