import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

interface Props {
    children?: ReactNode;
    fallback?: ReactNode;
    onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface State {
    hasError: boolean;
    error?: Error;
    errorInfo?: ErrorInfo;
}

class ErrorBoundary extends Component<Props, State> {
    public readonly props: Props;
    public state: State = {
        hasError: false
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        // @ts-ignore
        this.setState({ errorInfo });

        // Log to console in dev
        if (process.env.NODE_ENV === 'development') {
            console.error('Uncaught error:', error, errorInfo);
        }

        this.props.onError?.(error, errorInfo);
    }

    private handleReset = () => {
        // @ts-ignore
        this.setState({ hasError: false, error: undefined, errorInfo: undefined });
    };

    public render() {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            return (
                <Card className="p-8 m-8 border-red-200 bg-red-50">
                    <div className="text-center">
                        <div className="mb-4">
                            <div className="text-6xl mb-4">😅</div>
                            <h2 className="text-2xl font-bold text-red-800 mb-2">
                                Oups, une erreur est survenue
                            </h2>
                            <p className="text-red-600 mb-6">
                                Le composant a rencontré une erreur inattendue.
                                Vous pouvez réessayer ou recharger la page.
                            </p>
                        </div>

                        <div className="flex gap-4 justify-center mb-6">
                            <Button onClick={this.handleReset}>
                                Réessayer
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => window.location.reload()}
                            >
                                Recharger la page
                            </Button>
                        </div>

                        {process.env.NODE_ENV === 'development' && this.state.error && (
                            <details className="text-left mt-4">
                                <summary className="cursor-pointer text-sm font-bold text-red-800 hover:text-red-600">
                                    Détails techniques
                                </summary>
                                <div className="mt-2 p-4 bg-white rounded border border-red-100 overflow-auto max-h-96">
                                    <p className="font-mono text-xs text-red-600 font-bold mb-2">
                                        {this.state.error.toString()}
                                    </p>
                                    {this.state.errorInfo && (
                                        <pre className="font-mono text-[10px] text-slate-500">
                                            {this.state.errorInfo.componentStack}
                                        </pre>
                                    )}
                                </div>
                            </details>
                        )}
                    </div>
                </Card>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;