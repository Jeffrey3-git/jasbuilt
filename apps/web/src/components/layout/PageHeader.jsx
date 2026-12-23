import React from 'react';
import { motion } from 'motion/react';

const container = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };
const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

/**
 * Page title block. `command` renders as a terminal path above the title,
 * e.g. "~/leaderboard --sort=upvotes".
 */
export const PageHeader = ({ command, title, subtitle, actions }) => (
  <motion.header className="page-header" variants={container} initial="hidden" animate="show">
    <div className="page-header-copy">
      {command && (
        <motion.p className="page-command" variants={item}>
          <span className="page-command-prompt">$</span> {command}
        </motion.p>
      )}
      <motion.h1 variants={item}>{title}</motion.h1>
      {subtitle && (
        <motion.p className="page-subtitle" variants={item}>
          {subtitle}
        </motion.p>
      )}
    </div>
    {actions && (
      <motion.div className="page-header-actions" variants={item}>
        {actions}
      </motion.div>
    )}
  </motion.header>
);
