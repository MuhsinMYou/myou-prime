"""
MYouPrime - Excel to Firebase Migration Script
Wipes old transactions and re-imports from reordered Excel files.

Usage: python scripts/migrate.py --userId YOUR_UID --wipe
"""

import openpyxl
import json
import sys
import os
from datetime import datetime, timedelta

# Firebase Admin SDK
try:
    import firebase_admin
    from firebase_admin import credentials, firestore
except ImportError:
    print("Installing firebase-admin...")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "firebase-admin", "--quiet"])
    import firebase_admin
    from firebase_admin import credentials, firestore


# ---- CONFIG ----
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KGB_FILE = os.path.join(BASE_DIR, "Update", "ref", "kgb transactions.xlsx")
SBI_FILE = os.path.join(BASE_DIR, "Update", "ref", "sbi transactions.xlsx")
SERVICE_ACCOUNT_KEY = r"D:\TEST\MYou Prime\Update\myouprime-firebase-adminsdk-fbsvc-4416cd89c2.json"

# Map TAG values to dashboard categories
TAG_TO_CATEGORY = {
    "ROOM": "Bills & Utilities",
    "FK CB": "Other",
    "QV": "Other",
    "Work": "Freelance",
    "Food": "Food & Dining",
    "Grocery": "Food & Dining",
    "Shopping": "Shopping",
    "Travel": "Transportation",
    "EMI": "Loan EMI",
    "ATM": "ATM Withdrawal",
    "Salary": "Salary",
    "Recharge": "Bills & Utilities",
    "Entertainment": "Entertainment",
    "Education": "Education",
    "my": "Transfer",
}


def parse_excel(filepath, account_name):
    """Parse an Excel workbook and return a list of transaction dicts."""
    print(f"Parsing {account_name} ({os.path.basename(filepath)})...")
    if not os.path.exists(filepath):
        print(f"Error: File not found: {filepath}")
        return []

    wb = openpyxl.load_workbook(filepath, data_only=True)
    transactions = []
    initial_raw_balance = 0
    initial_credit = 0
    initial_debit = 0
    first_balance_found = False

    # Usually just one sheet, but logic handles multiple
    for sheet_name in wb.sheetnames:
        if sheet_name == "ALL": continue
        ws = wb[sheet_name]
        
        # Find header row (look for 'Sl No.' in col A / index 0)
        header_row = None
        for i, row in enumerate(ws.iter_rows(min_row=1, max_row=10, max_col=10, values_only=True), 1):
            if row[0] == "Sl No.":
                header_row = i
                break

        if header_row is None:
            print(f"  Skipping sheet '{sheet_name}' - no 'Sl No.' header found in Column A")
            continue

        # Parse data rows starting after header
        count = 0
        for row in ws.iter_rows(min_row=header_row + 1, max_col=10, values_only=True):
            sl_no = row[0]
            date_val = row[1]
            name = row[2]
            debit = row[3]
            credit = row[4]
            via = row[5]
            tag = row[6]
            balance = row[7]

            # Skip empty rows or rows without a name/date
            if sl_no is None or name is None or date_val is None:
                continue

            # Determine type and amount - robustly handle strings/headers
            try:
                debit_val = float(debit) if debit is not None else 0
                credit_val = float(credit) if credit is not None else 0
                
                if debit_val > 0:
                    tx_type = "debit"
                    amount = debit_val
                elif credit_val > 0:
                    tx_type = "credit"
                    amount = credit_val
                else:
                    amount = 0
                    tx_type = "debit" # placeholder
            except (ValueError, TypeError):
                continue

            # Parse date
            if isinstance(date_val, datetime):
                date_str = date_val.strftime("%Y-%m-%d")
                month_key = date_val.strftime("%Y-%m")
            elif date_val:
                try:
                    dt = None
                    if isinstance(date_val, str):
                        for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%Y/%m/%d", "%d/%m/%Y"):
                            try:
                                dt = datetime.strptime(date_val, fmt)
                                break
                            except: continue
                    if dt:
                        date_str = dt.strftime("%Y-%m-%d")
                        month_key = dt.strftime("%Y-%m")
                    else: continue
                except:
                    continue
            else:
                continue

            # Map category
            category = "Other"
            if tag:
                tag_str = str(tag).strip()
                category = TAG_TO_CATEGORY.get(tag_str, "Other")

            transactions.append({
                "date": date_str,
                "description": str(name).strip(),
                "amount": amount,
                "type": tx_type,
                "category": category,
                "account_name": account_name,
                "month": month_key,
                "via": str(via).strip() if via else "",
                "tag": str(tag).strip() if tag else "",
                "balance_snapshot": float(balance) if balance else None
            })
            
            if not first_balance_found and balance is not None:
                try:
                    initial_raw_balance = float(balance)
                    initial_credit = credit_val
                    initial_debit = debit_val
                    first_balance_found = True
                except: pass
                
            count += 1

        print(f"  Sheet '{sheet_name}': {count} transactions")

    # Correct opening balance: Balance_after_first - First_Credit + First_Debit
    opening_balance = initial_raw_balance - initial_credit + initial_debit
    return transactions, opening_balance


def main():
    import argparse
    parser = argparse.ArgumentParser(description="MYouPrime Transaction Import")
    parser.add_argument("--userId", help="Firebase User ID")
    parser.add_argument("--wipe", action="store_true", help="Wipe all transactions before upload")
    parser.add_argument("--upload", action="store_true", help="Perform the upload to Firestore")
    args = parser.parse_args()

    print("=" * 60)
    print("MYouPrime - Reordered Transaction Sync")
    print("=" * 60)

    # 1. Parse Excel files
    kgb_txns, kgb_init = parse_excel(KGB_FILE, "Kerala Gramin Bank")
    sbi_txns, sbi_init = parse_excel(SBI_FILE, "State Bank of India")
    
    init_balances = {
        "Kerala Gramin Bank": kgb_init,
        "State Bank of India": sbi_init
    }
    
    all_txns_raw = kgb_txns + sbi_txns
    if not all_txns_raw:
        print("No transactions found. Aborting.")
        return

    # 2. Assign stable orders
    all_txns = []
    base_time = datetime.utcnow()
    current_time = base_time - timedelta(days=365)
    for i, tx in enumerate(all_txns_raw):
        tx_timestamp = current_time + timedelta(seconds=i)
        tx["createdAt"] = tx_timestamp.isoformat() + "Z"
        tx["orderIndex"] = i
        all_txns.append(tx)

    print(f"Total parsed: {len(all_txns)} transactions")

    # Save for review
    output_file = os.path.join(BASE_DIR, "migration_data.json")
    with open(output_file, "w") as f:
        json.dump(all_txns, f, indent=2, default=str)
    print(f"Data saved to {output_file} for inspection.")

    # 3. Firestore Operations
    if args.upload:
        if not args.userId:
            print("Error: --userId is required for upload.")
            return
        
        if not os.path.exists(SERVICE_ACCOUNT_KEY):
            print(f"Error: {SERVICE_ACCOUNT_KEY} not found.")
            return

        print("\nConnecting to Firestore...")
        cred = credentials.Certificate(SERVICE_ACCOUNT_KEY)
        firebase_admin.initialize_app(cred)
        db = firestore.client()

        # Fetch/Create Accounts
        print("Ensuring accounts exist in Firestore...")
        required_accounts = ["Kerala Gramin Bank", "State Bank of India"]
        name_to_id = {}
        
        existing_accs = db.collection("accounts").where("userId", "==", args.userId).stream()
        for doc in existing_accs:
            data = doc.to_dict()
            name_to_id[data.get("name")] = doc.id
        
        for name in required_accounts:
            if name not in name_to_id:
                print(f"   Creating missing account: {name}")
                new_acc_ref = db.collection("accounts").add({
                    "name": name,
                    "userId": args.userId,
                    "type": "bank",
                    "balance": 0,
                    "openingBalance": init_balances.get(name, 0),
                    "color": "#3b82f6" if "SBI" in name else "#10b981",
                    "createdAt": firestore.SERVER_TIMESTAMP
                })
                name_to_id[name] = new_acc_ref[1].id

        print(f"   Accounts ready: {list(name_to_id.keys())}")

        # Update opening balances for existing accounts too
        for name, acc_id in name_to_id.items():
            if name in init_balances:
                db.collection("accounts").document(acc_id).update({
                    "openingBalance": init_balances[name]
                })

        # Wipe legacy transactions for this user
        if args.wipe:
            print(f"Wiping existing transactions for user {args.userId}...")
            docs = db.collection("transactions").where("userId", "==", args.userId).stream()
            batch = db.batch()
            count = 0
            for doc in docs:
                batch.delete(doc.reference)
                count += 1
                if count % 500 == 0:
                    batch.commit()
                    batch = db.batch()
            batch.commit()
            print(f"   Deleted {count} documents.")

        # Upload in batches
        print(f"Uploading {len(all_txns)} transactions...")
        batch = db.batch()
        count = 0
        for tx in all_txns:
            acc_name = tx.pop("account_name")
            tx["accountId"] = name_to_id.get(acc_name)
            tx["account"] = acc_name
            tx["userId"] = args.userId
            
            ref = db.collection("transactions").document()
            batch.set(ref, tx)
            count += 1
            if count % 500 == 0:
                batch.commit()
                batch = db.batch()
                print(f"   Progress: {count}/{len(all_txns)}")
        batch.commit()
        print(f"\nSUCCESS! Migration complete.")

    else:
        print("\nReview 'migration_data.json'. Then run with:")
        print(f"   python scripts/migrate.py --userId YOUR_UID --upload --wipe")


if __name__ == "__main__":
    main()
