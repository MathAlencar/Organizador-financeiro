# -*- coding: utf-8 -*-
"""Normaliza Contas Geral.xlsx para o histórico do app."""
import json
from datetime import datetime, date
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "Planilha Exemplo" / "Contas Geral.xlsx"
OUT = ROOT / "src" / "data" / "history.json"

MONTHS = {
    "Fevereiro": 2,
    "Março": 3,
    "Abril": 4,
    "Maio": 5,
    "Junho": 6,
    "Julho": 7,
    "Agosto": 8,
    "Setembro": 9,
    "Outubro": 10,
    "Novembro": 11,
}
YEAR = 2026

PEOPLE = {
    "mãe": "Mãe",
    "mae": "Mãe",
    "irmã": "Irmã",
    "irma": "Irmã",
    "felype": "Felype",
    "amigos": "Amigos",
}

CATEGORIES = {
    "uber": "Uber",
    "spotify": "Spotify",
    "sporify": "Spotify",
    "faculdade": "Faculdade",
    "drogal": "Farmácia",
    "drogaria": "Farmácia",
    "farmacia": "Farmácia",
    "remedio": "Farmácia",
    "curtição": "Lazer",
    "curticao": "Lazer",
    "encontros": "Lazer",
    "besteira": "Lazer",
    "fratucci": "Lazer",
    "cabelo": "Cabelo",
    "academia": "Academia",
    "alimentação": "Comida",
    "alimentacao": "Comida",
    "comida": "Comida",
    "lanche": "Comida",
    "salgado": "Comida",
    "sorvete": "Comida",
    "pizza": "Comida",
    "café da manhã": "Comida",
    "cafe da manha": "Comida",
    "almoço": "Comida",
    "almoco": "Comida",
    "brazukis": "Comida",
    "carne": "Comida",
    "claro": "Claro",
    "roupa": "Roupas",
    "roupas": "Roupas",
    "cnpj - mei": "CNPJ MEI",
    "cnpj mei": "CNPJ MEI",
    "tecnologia": "Tecnologia",
    "documentos": "Trabalho",
    "cnh": "Trabalho",
    "gráfica": "Trabalho",
    "grafica": "Trabalho",
    "festa": "Festa",
    "festas": "Festa",
    "role": "Festa",
    "bebida": "Bebida",
    "bedida": "Bebida",
    "bar": "Bebida",
    "mercado": "Mercado",
    "whey": "Mercado",
    "gasolina": "Combustível",
    "posto": "Combustível",
    "sertanezina": "Sertanezina",
    "ifood": "iFood",
    "onibus": "Ônibus",
    "ônibus": "Ônibus",
    "buser": "Ônibus",
    "apple": "Apple",
    "apple tin": "Apple",
    "netflix": "Netflix",
    "google": "Google",
    "google one": "Google",
    "cursor ia": "Assinaturas",
    "ia": "Assinaturas",
    "suporte tv": "Casa",
    "celular": "Celular",
    "loja": "Compras",
    "compras online": "Compras",
    "itau": "Tarifas",
    "iof": "Tarifas",
    "paypal": "Tarifas",
    "viagem sp": "Viagem",
    "são paulo": "Viagem",
    "sao paulo": "Viagem",
    "hotel": "Viagem",
    "guardar dinheiro": "Reserva",
    "desconhecido": "Não classificado",
    "xxx": "Não classificado",
}

PIX = {
    "pix cartão",
    "pix cartao",
    "pix crédito",
    "pix credito",
}

INCOME = [
    (2, "Salário", 1760.43),
    (3, "Salário", 1780),
    (3, "Bonificação", 390),
    (3, "Projetos", 500),
    (4, "Salário", 1800),
    (4, "Bonificação", 507),
    (5, "Salário", 1800),
    (5, "Bonificação", 352),
    (6, "Salário", 1786),
    (6, "Bonificação", 203),
    (6, "Vendas", 200),
    (7, "Salário", 213.13),
    (7, "Projetos", 1800),
    (8, "Salário", 1709.60),
    (8, "Bonificação", 597.43),
    (8, "Projetos", 1659.94),
    (9, "Salário", 2364.32),
    (9, "Projetos", 3100),
    (9, "Vendas", 267.76),
    (10, "Salário", 2399),
    (10, "Projetos", 390),
    (11, "Salário", 2399),
]


def norm(value):
    return " ".join(str(value).strip().casefold().split())


def find_header(ws):
    for r in range(1, 8):
        for c in range(1, 8):
            if ws.cell(r, c).value == "Contas":
                return r, c
    raise RuntimeError(f"sem cabeçalho em {ws.title}")


def find_cols(ws, header_row, label_col):
    type_col = status_col = desc_col = date_col = None
    for r in (header_row - 1, header_row):
        if r < 1:
            continue
        for c in range(1, 12):
            raw = ws.cell(r, c).value
            if not isinstance(raw, str):
                continue
            token = norm(raw)
            if token == "tipo":
                type_col = c
            elif token in ("caregoria", "categoria", "situação", "situacao"):
                status_col = c
            elif token in ("descrição", "descricao"):
                desc_col = c
            elif token == "data":
                date_col = c
    amount_col = label_col + 1
    if status_col is None:
        for c in range(amount_col + 1, amount_col + 4):
            for r in range(header_row + 1, header_row + 12):
                if ws.cell(r, c).value in ("PAGO", "A PAGAR"):
                    status_col = c
                    break
            if status_col:
                break
    return amount_col, type_col, desc_col, date_col


def method_name(raw, label_key):
    if label_key in PIX:
        return "Pix"
    if isinstance(raw, str) and norm(raw) == "dinheiro":
        return "Dinheiro"
    return "Crédito"


def main():
    wb = openpyxl.load_workbook(SRC, data_only=False)
    rows = []
    unmapped = {}
    for sheet, month in MONTHS.items():
        ws = wb[sheet]
        header_row, label_col = find_header(ws)
        amount_col, type_col, desc_col, date_col = find_cols(ws, header_row, label_col)
        closed = month < 11
        for r in range(header_row + 1, (ws.max_row or 0) + 1):
            label = ws.cell(r, label_col).value
            amount = ws.cell(r, amount_col).value
            if not isinstance(label, str) or not label.strip():
                continue
            if not isinstance(amount, (int, float)) or amount == 0:
                continue
            key = norm(label)
            occurred = date(YEAR, month, 1)
            if date_col:
                raw_date = ws.cell(r, date_col).value
                if isinstance(raw_date, datetime):
                    occurred = raw_date.date()
                elif isinstance(raw_date, date):
                    occurred = raw_date
            extra = ""
            if desc_col and isinstance(ws.cell(r, desc_col).value, str):
                extra = ws.cell(r, desc_col).value.strip()
            description = label.strip()
            if extra and norm(extra) != key:
                description = f"{description} — {extra}"
            person = "Matheus"
            category = None
            kind = "expense"
            if key in ("pagamento",):
                kind = "settlement"
            elif key in ("devolução", "devolucao") or amount < 0:
                kind = "refund"
                if key in ("devolução", "devolucao"):
                    category = "Não classificado"
            if kind == "expense":
                if key in PEOPLE:
                    person = PEOPLE[key]
                    category = "Não classificado"
                elif key in PIX:
                    category = "Não classificado"
                elif key in CATEGORIES:
                    category = CATEGORIES[key]
                else:
                    category = "Não classificado"
                    unmapped[label.strip()] = unmapped.get(label.strip(), 0) + 1
            elif kind == "refund" and category is None:
                if key in PEOPLE:
                    person = PEOPLE[key]
                category = CATEGORIES.get(key, "Não classificado")
                if key not in CATEGORIES and key not in PEOPLE and key not in ("devolução", "devolucao"):
                    unmapped[label.strip()] = unmapped.get(label.strip(), 0) + 1
            method = method_name(ws.cell(r, type_col).value if type_col else None, key)
            status = "paid" if closed else "pending"
            reimbursed = bool(closed and person != "Matheus" and kind in ("expense", "refund"))
            rows.append(
                {
                    "occurred_on": occurred.isoformat(),
                    "description": description,
                    "amount": round(abs(float(amount)), 2),
                    "kind": kind,
                    "category": category,
                    "person": person,
                    "method": method,
                    "status": status,
                    "reimbursed": reimbursed,
                }
            )
    for month, name, amount in INCOME:
        rows.append(
            {
                "occurred_on": date(YEAR, month, 1).isoformat(),
                "description": name,
                "amount": round(amount, 2),
                "kind": "income",
                "category": name,
                "person": "Matheus",
                "method": "Dinheiro",
                "status": "paid" if month < 11 else "pending",
                "reimbursed": False,
            }
        )
    rows.sort(key=lambda item: (item["occurred_on"], item["kind"], item["description"]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"rows {len(rows)} -> {OUT}")
    print("unmapped", unmapped)
    from collections import Counter
    print(Counter((item["occurred_on"][:7], item["kind"]) for item in rows))


if __name__ == "__main__":
    main()
