import React from 'react'
import './widget.css'
type WidgetProps = {
    title: string;
    children:React.ReactNode;
}
const Widget = ({title, children}:WidgetProps) => {
  
  return (
    <div className="widget">
        <div className="widget-title"><h2>{title}</h2></div>
        <div className="widget-body">{children}</div>
    </div>
  )
}
export default Widget;

 