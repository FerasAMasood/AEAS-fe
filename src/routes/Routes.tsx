import React from 'react';
import { Routes as Router, Route } from "react-router-dom"
import Dashboard from '../Pages/Dashbord';
import PropertiesList from '../Pages/ListPages/PropertiesList';
import AddpropertyForm from '../Pages/Forms/AddPropertyForm';
import PropertyView from '../Pages/ViewPages/PropertyView';
import AdminPage from '../Pages/AdminPages/AdminPage';
import ManageDeviceCategories from '../Pages/AdminPages/ManageDeviceCategories';
import ManagePropertyTypes from '../Pages/AdminPages/ManagePropertyTypes';
import ManagePropertyUsage from '../Pages/AdminPages/ManagePropertyUsage';
import ManageDevices from '../Pages/AdminPages/ManageDevices';
import LookupForm from '../Pages/Forms/LookupForm';
import AddAbbreviation from '../Pages/Forms/AddAbbreviation';
import ManageAbbriviations from '../Pages/AdminPages/ManageAbbriviations';
import AddReportForm from '../Pages/Forms/AddReportForm';
import AddAbbreviationsForm from '../Pages/Forms/AddAbbreviationsForm';
import SummaryForm from '../Pages/Forms/SummaryForm';
import IntroductionForm from '../Pages/Forms/IntroductionForm';
import ReportsList from '../Pages/ReportsList';
import ManageTemplates from '../Pages/Forms/ManageTemplates';
import ManageEnergySources from '../Pages/AdminPages/ManageEnergySources';
import AddEnergySource from '../Pages/Forms/AddEnergySource';
import DocumentStructure from '../Pages/Forms/DocumentStructure';
import ManageUsers from '../Pages/AdminPages/ManageUsers';
import EbillsList from '../Pages/ListPages/EbillsList';
import AddEbillForm from '../Pages/Forms/AddEbillForm';
import EditEbillForm from '../Pages/Forms/EditEbillForm';
import BulkEbillForm from '../Pages/Forms/BulkEbillForm';
import PropertyEbillsView from '../Pages/ViewPages/PropertyEbillsView';
import TariffsList from '../Pages/ListPages/TariffsList';
import AddTariffForm from '../Pages/Forms/AddTariffForm';
import EditTariffForm from '../Pages/Forms/EditTariffForm';
import BulkTariffForm from '../Pages/Forms/BulkTariffForm';
import DeviceView from '../Pages/ViewPages/DeviceView';
import AbbreviationView from '../Pages/ViewPages/AbbreviationView';
import PropertyTypeView from '../Pages/ViewPages/PropertyTypeView';
import PropertyUsageView from '../Pages/ViewPages/PropertyUsageView';
import CategoryView from '../Pages/ViewPages/CategoryView';
import Login from '../Pages/Auth/Login';
import ProtectedRoute from '../Components/ProtectedRoute';
import EquationDemo from "../Pages/Demos/EquationDemo";

// Wrapper component to pass settingsType as prop
const LookupFormWrapper: React.FC<{ settingsType: string }> = ({ settingsType }) => {
  return <LookupForm settingsType={settingsType} />;
};

const Routes: React.FC = () => (
    <Router>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            
            {/* Protected routes */}
            <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/properties" element={<ProtectedRoute><PropertiesList /></ProtectedRoute>} />
            <Route path="/properties/add" element={<ProtectedRoute><AddpropertyForm /></ProtectedRoute>} />
            <Route path="/properties/view/:id" element={<ProtectedRoute><PropertyView /></ProtectedRoute>} />
            <Route path="/properties/view/:id/ebills" element={<ProtectedRoute><PropertyEbillsView /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
        <Route path="/admin/manage-device-categories" element={<ProtectedRoute><ManageDeviceCategories /></ProtectedRoute>} />
        <Route path="/categories/view/:id" element={<ProtectedRoute><CategoryView /></ProtectedRoute>} />
        <Route path="/admin/manage-property-types" element={<ProtectedRoute><ManagePropertyTypes /></ProtectedRoute>} />
        <Route path="/property_type/view/:id" element={<ProtectedRoute><PropertyTypeView /></ProtectedRoute>} />
        <Route path="/admin/manage-property-usage" element={<ProtectedRoute><ManagePropertyUsage /></ProtectedRoute>} />
        <Route path="/property_usage/view/:id" element={<ProtectedRoute><PropertyUsageView /></ProtectedRoute>} />
        <Route path="/admin/manage-devices" element={<ProtectedRoute><ManageDevices /></ProtectedRoute>} />
        <Route path="/admin/manage-devices/add" element={<ProtectedRoute><LookupFormWrapper settingsType="devices" /></ProtectedRoute>} />
        <Route path="/devices/view/:id" element={<ProtectedRoute><DeviceView /></ProtectedRoute>} />
        <Route path="/admin/settings/:settingsType" element={<ProtectedRoute><LookupForm /></ProtectedRoute>} />
        <Route path="/admin/settings/:settingsType/:id" element={<ProtectedRoute><LookupForm /></ProtectedRoute>} />
        <Route path="/admin/abbreviations" element={<ProtectedRoute><ManageAbbriviations /></ProtectedRoute>} />
        <Route path="/abbreviations/view/:id" element={<ProtectedRoute><AbbreviationView /></ProtectedRoute>} />
        <Route path="/admin/abbreviations/add" element={<ProtectedRoute><AddAbbreviation /></ProtectedRoute>} />
        <Route path="/admin/abbreviations/edit/:id" element={<ProtectedRoute><AddAbbreviation /></ProtectedRoute>} />
        <Route path="/admin/templates" element={<ProtectedRoute><ManageTemplates /></ProtectedRoute>} />
        <Route path="/add-report/:prop_id?/:report_id?" element={<ProtectedRoute><AddReportForm /></ProtectedRoute>} />
        <Route path="/add-abbreviations-report/:id" element={<ProtectedRoute><AddAbbreviationsForm/></ProtectedRoute>} />
        <Route path="/add-summary-report/:id" element={<ProtectedRoute><SummaryForm/></ProtectedRoute>} />
        <Route path="/add-introduction-report/:id" element={<ProtectedRoute><IntroductionForm/></ProtectedRoute>} />
        <Route path="/list-reports/" element={<ProtectedRoute><ReportsList/></ProtectedRoute>} />
        
        <Route path="/admin/energy-sources" element={<ProtectedRoute><ManageEnergySources /></ProtectedRoute>} />
        <Route path="/admin/energy-sources/add" element={<ProtectedRoute><AddEnergySource /></ProtectedRoute>} />
        <Route path="/admin/manage-users" element={<ProtectedRoute><ManageUsers /></ProtectedRoute>} />
        <Route path="/reports/report-builder/:report_id?" element={<ProtectedRoute><DocumentStructure /></ProtectedRoute>} />
        
        {/* Ebills Routes */}
        <Route path="/ebills" element={<ProtectedRoute><EbillsList /></ProtectedRoute>} />
        <Route path="/ebills/add" element={<ProtectedRoute><AddEbillForm /></ProtectedRoute>} />
        <Route path="/ebills/edit/:id" element={<ProtectedRoute><EditEbillForm /></ProtectedRoute>} />
        <Route path="/ebills/bulk" element={<ProtectedRoute><BulkEbillForm /></ProtectedRoute>} />

        {/* Tariffs Routes */}
        <Route path="/tariffs" element={<ProtectedRoute><TariffsList /></ProtectedRoute>} />
        <Route path="/tariffs/add" element={<ProtectedRoute><AddTariffForm /></ProtectedRoute>} />
        <Route path="/tariffs/edit/:id" element={<ProtectedRoute><EditTariffForm /></ProtectedRoute>} />
        <Route path="/tariffs/bulk" element={<ProtectedRoute><BulkTariffForm /></ProtectedRoute>} />

        {/* Demos */}
        <Route path="/demo/equations" element={<ProtectedRoute><EquationDemo /></ProtectedRoute>} />


          {/* <Route path="/documents" element={<DocumentsList />} /> */}
          {/* <Route path="/documents/:id/edit" element={<DocumentEditor />} /> */}
          {/* <Route path="/documents/:id/preview" element={<DocumentPreview />} /> */}


        


        
            {/* <Route  path="/publishers" element={<PublishersList />} />
            <Route  path="/authors" element={<AuthorsList />} />
            <Route  path="/subjects" element={<SubjectsList />} />
            <Route  path="/books" element={<BooksList />} />
            <Route path="/book-lending" element={<BookLending />} />
            <Route path="/nationalities/view/:id" element={<ViewNationality />} />
            <Route path="/authors/view/:id" element={<ViewAuthor />} />
            <Route path="/subjects/view/:id" element={<ViewSubject />} />
            <Route path="/publishers/view/:id" element={<ViewPublisher />} />
            <Route path="/publishers/add" element={<AddPublisherForm />} />
            <Route path="/authors/add" element={<AddAuthorForm />} />
            <Route path="/subjects/add" element={<AddSubjectForm />} />
            <Route path="/books/view/:id" element={<ViewBook />} />
            <Route path="/books/add" element={<AddBookForm />} />
            <Route path='*' element={<Notfound />} /> */}
    </Router>
);

export default Routes;
