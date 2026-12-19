import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um imprevisto ao carregar esta tela.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Erro capturado pela aplicação:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FDFCF8] px-6 py-16 text-[#292524]">
          <div className="w-full max-w-md rounded-[2.5rem] bg-white p-10 text-center shadow-soft">
            <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#FFE4E1]">
              <span className="h-3 w-3 rounded-full bg-[#FFB7B2]" />
            </div>
            <h1 className="text-2xl font-medium tracking-tight text-[#292524]">
              Precisamos recarregar um instante
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#78716C]">
              Algo não saiu como esperado ao abrir seu painel. Seus dados salvos continuam
              protegidos.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-7 inline-flex h-11 items-center justify-center rounded-full bg-[#292524] px-7 text-sm font-medium text-white transition-transform duration-200 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#292524]"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
