CREATE TABLE schema_revisions (
	id INTEGER NOT NULL, 
	created INTEGER, 
	number INTEGER, 
	PRIMARY KEY (id), 
	UNIQUE (number)
);
CREATE INDEX ix_schema_revisions_created ON schema_revisions (created);
CREATE TABLE vouchers (
	id INTEGER NOT NULL, 
	created INTEGER, 
	student INTEGER, 
	payment INTEGER, 
	value INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(student) REFERENCES users (id), 
	FOREIGN KEY(payment) REFERENCES payments (id)
);
CREATE INDEX ix_vouchers_created ON vouchers (created);
CREATE INDEX ix_vouchers_payment ON vouchers (payment);
CREATE INDEX ix_vouchers_student ON vouchers (student);
