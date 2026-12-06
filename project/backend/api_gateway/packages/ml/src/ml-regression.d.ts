declare module 'ml-regression' {
  export interface RegressionModel {
    predict(x: number): number;
    score(x: number[], y: number[]): number;
    toJSON(): object;
  }

  export interface SLR extends RegressionModel {
    slope: number;
    intercept: number;
  }

  export interface PolynomialRegression extends RegressionModel {
    degree: number;
    coefficients: number[];
  }

  export interface MultivariateLinearRegression extends RegressionModel {
    coefficients: number[];
  }

  export class SLR {
    constructor(x: number[], y: number[]);
    predict(x: number): number;
    score(x: number[], y: number[]): number;
    toJSON(): object;
    slope: number;
    intercept: number;
  }

  export class PolynomialRegression {
    constructor(x: number[], y: number[], degree: number);
    predict(x: number): number;
    score(x: number[], y: number[]): number;
    toJSON(): object;
    degree: number;
    coefficients: number[];
  }

  export class MultivariateLinearRegression {
    constructor(x: number[][], y: number[]);
    predict(x: number[]): number;
    score(x: number[][], y: number[]): number;
    toJSON(): object;
    coefficients: number[];
  }
}