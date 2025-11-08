import React, { ReactNode } from 'react'

function ItemTitle({children}:{children: ReactNode}) {
  return (
    <h2>{children}</h2>
  )
}

export default ItemTitle