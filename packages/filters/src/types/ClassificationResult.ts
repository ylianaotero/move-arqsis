/**
 * Salida del paso de clasificacion (Strategy). Un categoryId null indica que no se pudo asignar categoria automatica. 
 */
export interface ClassificationResult {
    categoryId: string | null;
    
    /** Identificador de la estrategia que produjo este resultado, aportando trazabilidad */
    strategyId: string;
}
