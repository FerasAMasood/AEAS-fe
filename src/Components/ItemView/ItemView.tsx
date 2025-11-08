import React from 'react'
import { useLocation } from "react-router-dom";
import "./view-page.css";
import ActionRow from '../ActionRow/ActionRow';
import ItemTitle from './ItemTitle';
import ItemDetails from './ItemDetails';
import DetailsRow from './DetailsRow';
import DetailsHeader from './DetailsHeader';
import DetailsData from './DetailsData';
import {format, intlFormatDistance } from 'date-fns';


function ItemView({endpoint, children}:{endpoint:string, children:React.ReactNode}) {
  const location = useLocation();
  let data = location.state;
  if (!data) {
  }
  return (
    <div className="page view-page">
      {children}
      <small>
        Record created {' '}
        <b title={format(new Date(data.created_at), 'yyyy-MM-dd hh:mm')}>{intlFormatDistance(new Date() , new Date(data.created_at))}</b> {' '}
        and last updated {' '}
        <b title={format(new Date(data.updated_at), 'yyyy-MM-dd hh:mm')}>{intlFormatDistance(new Date() , new Date(data.updated_at))}</b>  {' '}
      </small>
      <ActionRow>
        <ActionRow.EditButton/>
        <ActionRow.DeleteButton />
      </ActionRow>
    </div>
  )
}
ItemView.ItemTitle = ItemTitle;
ItemView.ItemDetails = ItemDetails;
ItemView.DetailsRow = DetailsRow;
ItemView.DetailsHeader = DetailsHeader;
ItemView.DetailsData = DetailsData;
export default ItemView