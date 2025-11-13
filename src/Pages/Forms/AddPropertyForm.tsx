import React, { useState } from "react";
import { SubmitHandler, useForm } from "react-hook-form";
import { DevTool } from "@hookform/devtools";
import { yupResolver } from "@hookform/resolvers/yup";
import { PropertySchema } from "../../Schemas/PropertySchema";
import { useMutation } from "react-query";
import "./forms.css";
import { api } from "../../api";
import PageTitle from "../../Components/PageTitle";
type FormValues = {
  property_name: string;
  property_type: 'warehouse' | 'apartment' | 'separate house' | 'building';
  property_usage: 'residential' | 'industrial' | 'managerial' | 'commercial';
  floor_number: number;
  property_area: number;
  number_of_rooms: number;
  property_isolation_type: string;
  property_address: string;
  property_description: string;
  number_of_floors: number;
};
function AddpropertyForm() {
  const form = useForm<FormValues>({
    resolver: yupResolver(PropertySchema),
  });

  const { register, control, handleSubmit, formState } = form;
  const { errors } = formState;
  const [type] = useState(1)
  const propertyTypes = [
    {
      id: 1,
      name: 'apartment',
    },
    {
      id: 2,
      name: 'Seperate home',
    },
    {
      id: 3,
      name: 'Building',
    },
    {
      id: 4,
      name: 'Wearhouse',
    },
  ]
  const propertyUsages = [
    {
      id: 1,
      name: 'residential',
    },
    {
      id: 2,
      name: 'Commercial',
    },
    {
      id: 3,
      name: 'Industrial',
    },
    {
      id: 4,
      name: 'Managerial',
    },
    {
      id: 5,
      name: 'Educational',
    },
  ];

  const createProperty = async (property:FormValues)=> {
    const response = await api.post(`/properties`, property);
    return response.data;
  }
  const mutation = useMutation(createProperty, {
    onSuccess: () => {
      console.log('Property created successfully');
    },
    onError: (error) => {
      console.error('Error creating property', error);
    }
  });
  const onSubmit: SubmitHandler<FormValues> = (data) => {
    mutation.mutate(data);
  };
  return (
    <div>
      <PageTitle title="Add Property" />
      <h2>Add Property</h2>
      <form onSubmit={(handleSubmit(onSubmit))}>
      <div className="input-group">
          <label>Property name</label>
          <input
            type="text"
            placeholder="Property name"
            {...register("property_name")}
          />
          <p className="form-error">{errors.property_name?.message}</p>
        </div>
        <div className="input-group">
          <label>Property type</label>
          {propertyTypes?.length && (<select {...register("property_type")}>
             {propertyTypes?.map((item:any)=>{
                return (
                    <option key={item.id} value={item.name}>{item.name}</option>
                )
             })}   
          </select>)}
          <p className="form-error">{errors.property_type?.message}</p>
        </div>
        <div className="input-group">
          <label>Property usage</label>
          {propertyUsages?.length && (<select {...register('property_usage')}>
             {propertyUsages?.map((item:any)=>{
                return (
                    <option key={item.id} value={item.name}>{item.name}</option>
                )
             })}   
          </select>)}
          <p className="form-error">{errors.property_usage?.message}</p>
        </div>
        {
        true && (<div className="input-group">
        <label>number of floors</label>
        <input
          type="number"
          placeholder="number of floorts"
          {...register("number_of_floors")}
        />
        <p className="form-error">{errors.number_of_floors?.message}</p>
      </div>)
        }
         {
        true && (<div className="input-group">
        <label>Floor number</label>
        <input
          type="number"
          placeholder="Floor number"
          {...register("floor_number")}
        />
        <p className="form-error">{errors.floor_number?.message}</p>
      </div>)
        }
        <div className="input-group">
          <label>Property area { type === 3 && "total"} (quare meters)</label>
          <input
            type="number"
            placeholder="Property area"
            {...register("property_area")}
          />
          <p className="form-error">{errors.property_area?.message}</p>
        </div>
        
        <div className="input-group">
          <label>Number of rooms</label>
          <input
            type="number"
            placeholder="Number of rooms"
            {...register("number_of_rooms")}
          />
          <p className="form-error">{errors.number_of_rooms?.message}</p>
        </div>
        
        <div className="input-group">
          <label>Property isolation type</label>
          <input
            type="text"
            placeholder="Property isolation type"
            {...register("property_isolation_type")}
          />
          <p className="form-error">{errors.property_isolation_type?.message}</p>
        </div>
        <div className="input-group">
          <label>Property address</label>
          <input
            type="text"
            placeholder="Property address"
            {...register("property_address")}
          />
          <p className="form-error">{errors.property_address?.message}</p>
        </div>
        <div className="input-group">
          <label>Property description</label>
          <textarea
            placeholder="Property description"
            {...register("property_description")}
          ></textarea>
          <p className="form-error">{errors.property_description?.message}</p>
        </div>
        <div className="input-group">
          <input type="submit" value="Add Property" />
        </div>
      </form>
      <DevTool control={control} />
    </div>
  );
}

export default AddpropertyForm;
