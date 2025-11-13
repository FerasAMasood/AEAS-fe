import React, { useState } from "react";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import { useNotification } from "../../contexts/NotificationContext";

const ManageTemplates: React.FC = () => {
  const { showNotification } = useNotification();
  // State for each editor
  const [reportSummary, setReportSummary] = useState<string>(`The goal of the GROW project is to enhance economic empowerment and increase prosperity for low-income women and youth, particularly female youth, in the West Bank. The project will seek to achieve this by adopting a gender transformative approach aimed at recognizing, formalizing, and amplifying women’s existing roles in key value chains whilst promoting women’s increased decision-making and control over income, assets, and productive resources. This project will focus specifically on value chains, where significant potential exists to empower women, including female youth, to move beyond their essential but largely unrecognized roles, ultimately contributing to their increased agency in both economic and social spheres. Towards this end within the renewable energy sector, Grow Project is set to leverage energy-and economic related national policies to advance the recognition of women not only as users of energy, but also as providers and decision makers at all levels of the energy value chain. Such transformation shall result in increased opportunities for women and men to benefit fully from the energy sector’s economic and investment opportunities, as well as expand emission reduction opportunities.

Energy Audit aims to reduce energy consumption by a minimum of 20% through the renovation of homes and association buildings, and the renovation primarily targets the consumption of their electrical appliances and building veneer by raising the insulation of walls, roofs, doors and windows. Each building will be studied separately, and the elements related to energy, water and the internal environment will be evaluated to reduce energy consumptionEach building will be studied separately, and the elements related to energy, water and the internal environment will be evaluated in order to reduce energy consumption. In addition, the auditor will provide advice and guidance on saving energy for the target groups.

An energy Audit study was performed for “Rummanah Charity Association buildings” the kindergarten and the association building in Rummanah village in Jenin city. The study objective was to obtain an overview of existing energy consuming systems related to lighting and electrical appliances, heating and cooling systems. T o identify areas of inefficiencies and develop economically feasible technical solutions for reducing energy consumption and improving efficiency.


Walk-through and data collections wereas performed to count the area of the building, number of devices, number of occupancies, getting more details from the employees, to determine the consumption of each device if possible. Energy savings opportunities for the major systems that consumed energy have been identified, which include electrical appliances, and no/low-cost opportunities.

`);
  const [reportIntroduction, setReportIntroduction] = useState<string>(`Energy audit (EA) is the process of evaluating energy consumption in a specific facility to discover the causes of wasting electrical energy. It involves identifying opportunities to save energy and providing recommendations to improve energy efficiency and reducing losses in terms of electrical energy. Additionally, energy audits explore the possibility of applying energy saving technologies, appliances and equipment, thus decreasing costs on the energy consumers and increasing their awareness about how to rationalizing electricity consumption and efficient use of energy. Energy audits contribute to environmental sustainability by reducing carbon emissions and harmful gases.
 An energy audit (EA) conducted for [property_name], which is located in [property_address], The audit was conducted by [auditor_name]. 
Before the site visit, we were provided with essential information by the property owner, such as Such as electrical bills for the last three years, fuel consumption, number of air conditioners and their capacity in tons, type of lighting LED/fluorescent, etc.
A comprehensive tour of the building was conducted, and the data collection process began. All possible information about the building's systems and electrical devices was gathered, and the necessary notes were taken. For the lighting system, a LUX meter was used, and in each room, the number of lighting units was recorded, along with their type, wattage, operating time and any faulty units. Regarding the cooling and heating system, the number of air conditioners and their capacity in tons were noted with operating time and any faulty units. A device was used to measure the temperature and humidity in each room to determine if the environment was suitable for the comfort zone of the staff and patients. Additionally, all electrical devices were surveyed as much as possible with their nameplates and necessary information about it collected. By the end of the visit, a clear understanding was formed regarding the systems with the highest electricity consumption and potential energy-saving opportunities.
After completing the data collection, the analysis of the electricity bills began, and the data obtained during the field visit was organized into a table to identify the necessary useful information. Each system (lighting, air conditioners, and electrical appliances) was analyzed separately to determine its total consumption and achieve an energy balance. Upon finishing the data analysis, energy-saving opportunities were identified, and financial calculations along with the savings percentage for each opportunity were conducted.
`);

  // Handlers for saving data
  const saveReportSummary = () => {
    console.log("Report Summary Saved:", reportSummary);
    showNotification("Report Summary Saved Successfully!", 'success');
    // Add your save logic here, e.g., API call to save the reportSummary
  };

  const saveReportIntroduction = () => {
    console.log("Report Introduction Saved:", reportIntroduction);
    showNotification("Report Introduction Saved Successfully!", 'success');
    // Add your save logic here, e.g., API call to save the reportIntroduction
  };

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Manage Templates</h1>

      {/* Report Summary Section */}
      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-2">Report Summary</h2>
        <ReactQuill
          value={reportSummary}
          onChange={(content) => setReportSummary(content)}
          className="mb-4"
          theme="snow"
        />
        <button
          onClick={saveReportSummary}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          Save Summary
        </button>
      </div>

      {/* Report Introduction Section */}
      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-2">Report Introduction</h2>
        <ReactQuill
          value={reportIntroduction}
          onChange={(content) => setReportIntroduction(content)}
          className="mb-4"
          theme="snow"
        />
        <button
          onClick={saveReportIntroduction}
          className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors"
        >
          Save Introduction
        </button>
      </div>
    </div>
  );
};

export default ManageTemplates;
