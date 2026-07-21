import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { TeacherRouter } from './TeacherRouter';

const TeacherRoutes: React.FC = () => (
  <Routes>
    <Route path="/*" element={<TeacherRouter />} />
  </Routes>
);

export default TeacherRoutes;
