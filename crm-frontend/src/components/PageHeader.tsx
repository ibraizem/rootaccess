import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface PageHeaderProps {
    left?: React.ReactNode;
    right?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ left, right }) => {
    const [leftNode, setLeftNode] = useState<Element | null>(null);
    const [rightNode, setRightNode] = useState<Element | null>(null);

    useEffect(() => {
        setLeftNode(document.getElementById('navbar-left'));
        setRightNode(document.getElementById('navbar-right'));
    }, []);

    return (
        <>
            {left && leftNode ? createPortal(left, leftNode) : null}
            {right && rightNode ? createPortal(right, rightNode) : null}
        </>
    );
};
