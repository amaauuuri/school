"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

interface FlowStep {
  id: number;
  label: string;
  icon: IconName;
  title: string;
  description: string;
}

const STEPS: FlowStep[] = [
  {
    id: 1,
    label: "Mesa",
    icon: "table",
    title: "Elige la mesa",
    description: "El mesero selecciona la mesa y empieza la comanda.",
  },
  {
    id: 2,
    label: "Comanda",
    icon: "order",
    title: "Toma la orden",
    description: "Agrega platillos y notas. La orden se guarda al instante.",
  },
  {
    id: 3,
    label: "Caja",
    icon: "card",
    title: "Cobra la cuenta",
    description: "IVA, propina y método de pago en una sola pantalla.",
  },
  {
    id: 4,
    label: "Reporte",
    icon: "chart",
    title: "Revisa el turno",
    description: "La venta se suma a los reportes del día.",
  },
];

export function RestaurantFlowAnimation() {
  const [activeStep, setActiveStep] = useState(1);
  const active = STEPS[activeStep - 1];

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveStep((current) => (current === STEPS.length ? 1 : current + 1));
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flow-widget">
      <div className="flow-widget__header">
        <span className="badge badge--primary">Cómo funciona</span>
        <h3 className="flow-widget__title">Del pedido al reporte</h3>
        <p className="flow-widget__subtitle">
          Cuatro pasos, una sola fuente de datos.
        </p>
      </div>

      <div className="flow-steps" role="group" aria-label="Pasos del flujo">
        {STEPS.map((step) => {
          const isActive = step.id === activeStep;
          return (
            <button
              key={step.id}
              type="button"
              className={`flow-step ${isActive ? "flow-step--active" : ""}`}
              onClick={() => setActiveStep(step.id)}
              aria-pressed={isActive}
              aria-label={`Paso ${step.id}: ${step.title}`}
            >
              <span className="flow-step__icon" aria-hidden="true">
                <Icon name={step.icon} size={20} />
              </span>
              <span className="flow-step__label">{step.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flow-detail" aria-live="polite">
        <div className="flow-detail__number" aria-hidden="true">
          {active.id}
        </div>
        <div>
          <h4 className="flow-detail__title">{active.title}</h4>
          <p className="flow-detail__description">{active.description}</p>
        </div>
      </div>
    </div>
  );
}
