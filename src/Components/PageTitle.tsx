import { Helmet } from "react-helmet-async";

interface PageTitleProps {
  title: string;
}

export default function PageTitle({ title }: PageTitleProps) {
  return (
    <Helmet>
      <title>{title} - AEAS</title>
    </Helmet>
  );
}

