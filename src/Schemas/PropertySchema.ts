import * as yup from 'yup';

export const PropertySchema = yup.object({
  property_name: yup.string().required("Property name is required"),
  property_usage: yup
    .mixed<'residential' | 'industrial' | 'managerial' | 'commercial'>()
    .oneOf(['residential', 'industrial', 'managerial', 'commercial'])
    .required("Property usage is required"),
  property_type: yup
    .mixed<'warehouse' | 'apartment' | 'separate house' | 'building'>()
    .oneOf(['warehouse', 'apartment', 'separate house', 'building'])
    .required("Property type is required"),
  property_address: yup.string().required("Property address is required"),
  property_description: yup.string().required("Property description is required"),
  number_of_floors: yup.number().required("Number of floors is required").integer("Number of floors must be an integer").min(1, "Number of floors must be at least 1"),
  floor_number: yup.number().required("Floor number is required").integer("Floor number must be an integer").min(0, "Floor number cannot be negative"),
  property_area: yup.number().required("Property area is required").positive("Property area must be positive"),
  number_of_rooms: yup.number().required("Number of rooms is required").integer("Number of rooms must be an integer").min(1, "Number of rooms must be at least 1"),
  property_isolation_type: yup.string().required("Property isolation type is required")
});
